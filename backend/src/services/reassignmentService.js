import mongoose from 'mongoose';
import { EventRequirement } from '../models/EventRequirement.js';
import { Proposal } from '../models/Proposal.js';
import { BookingHistory } from '../models/BookingHistory.js';

export const ALLOWED_HEADER_ROLES = ['CLIENT', 'ADMIN', 'PROFESSIONAL'];
export const MIN_REASON_LENGTH = 5;

export class HttpError extends Error {
  constructor(status, code, message, details = null) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

const STATUS_SORT_ORDER = {
  BOOKED: 0,
  ACTIVE: 1,
  REPLACED: 2,
  CANCELLED: 3,
};

/**
 * Computes live guardrail state for a requirement so both API enforcement and UI
 * badges derive from the exact same policy rules.
 */
export function evaluateGuardrails(requirement, now = new Date()) {
  const eventStartMs = new Date(requirement.eventStartTime).getTime();
  const hoursUntilEvent = Number(((eventStartMs - now.getTime()) / (1000 * 60 * 60)).toFixed(2));
  const isWithinCutoff = hoursUntilEvent < requirement.cutoffHours;
  const isEventStarted = hoursUntilEvent <= 0;
  const remainingClientReassignments = Math.max(
    0,
    requirement.maxClientReassignments - requirement.reassignmentCount
  );
  const isCapReached = requirement.reassignmentCount >= requirement.maxClientReassignments;

  let clientBlockReason = null;
  let clientBlockCode = null;
  if (requirement.status !== 'BOOKED') {
    clientBlockCode = 'INVALID_REQUIREMENT_STATE';
    clientBlockReason = `Requirement is ${requirement.status} and cannot be reassigned.`;
  } else if (isEventStarted) {
    clientBlockCode = 'EVENT_ALREADY_STARTED';
    clientBlockReason = 'Event start time has already passed; client changes are locked.';
  } else if (isWithinCutoff) {
    clientBlockCode = 'CUTOFF_WINDOW_LOCKED';
    clientBlockReason = `Within ${requirement.cutoffHours}h cutoff window (${Math.max(0, hoursUntilEvent).toFixed(1)}h remaining). GoPratle Admin escalation required.`;
  } else if (isCapReached) {
    clientBlockCode = 'MAX_REASSIGNMENTS_REACHED';
    clientBlockReason = `Client reassignment cap reached (${requirement.reassignmentCount}/${requirement.maxClientReassignments}). GoPratle Admin override required.`;
  }

  return {
    maxClientReassignments: requirement.maxClientReassignments,
    reassignmentCount: requirement.reassignmentCount,
    remainingClientReassignments,
    isCapReached,
    cutoffHours: requirement.cutoffHours,
    hoursUntilEvent,
    isWithinCutoff,
    isEventStarted,
    canClientReassign: clientBlockCode === null,
    clientBlockCode,
    clientBlockReason,
  };
}

export async function listEnrichedRequirements() {
  const requirements = await EventRequirement.find().sort({ eventStartTime: 1 }).lean();
  const requirementIds = requirements.map((r) => r._id);

  const [allProposals, allHistory] = await Promise.all([
    Proposal.find({ requirementId: { $in: requirementIds } }).lean(),
    BookingHistory.find({ requirementId: { $in: requirementIds } })
      .sort({ sequence: 1 })
      .lean(),
  ]);

  const proposalsByReq = new Map();
  for (const proposal of allProposals) {
    const key = proposal.requirementId.toString();
    if (!proposalsByReq.has(key)) proposalsByReq.set(key, []);
    proposalsByReq.get(key).push(proposal);
  }

  const historyByReq = new Map();
  for (const entry of allHistory) {
    const key = entry.requirementId.toString();
    if (!historyByReq.has(key)) historyByReq.set(key, []);
    historyByReq.get(key).push(entry);
  }

  const now = new Date();
  return requirements.map((req) => enrichRequirement(req, proposalsByReq, historyByReq, now));
}

export async function getEnrichedRequirementById(requirementId) {
  if (!mongoose.isValidObjectId(requirementId)) {
    throw new HttpError(400, 'INVALID_ID', 'Invalid requirement ID format.');
  }

  const requirement = await EventRequirement.findById(requirementId).lean();
  if (!requirement) {
    throw new HttpError(404, 'REQUIREMENT_NOT_FOUND', 'Event requirement not found.');
  }

  const [proposals, history] = await Promise.all([
    Proposal.find({ requirementId: requirement._id }).lean(),
    BookingHistory.find({ requirementId: requirement._id }).sort({ sequence: 1 }).lean(),
  ]);

  const proposalsByReq = new Map([[requirement._id.toString(), proposals]]);
  const historyByReq = new Map([[requirement._id.toString(), history]]);
  return enrichRequirement(requirement, proposalsByReq, historyByReq, new Date());
}

function enrichRequirement(req, proposalsByReq, historyByReq, now) {
  const key = req._id.toString();
  const rawProposals = proposalsByReq.get(key) || [];
  const proposals = [...rawProposals].sort((a, b) => {
    const orderDiff = (STATUS_SORT_ORDER[a.status] ?? 99) - (STATUS_SORT_ORDER[b.status] ?? 99);
    if (orderDiff !== 0) return orderDiff;
    return a.quoteAmount - b.quoteAmount;
  });

  const bookedProposal = proposals.find((p) => p.status === 'BOOKED') || null;
  const activeProposals = proposals.filter((p) => p.status === 'ACTIVE');
  const unavailableProposals = proposals.filter(
    (p) => p.status === 'CANCELLED' || p.status === 'REPLACED'
  );
  const bookingHistory = historyByReq.get(key) || [];

  return {
    ...req,
    bookedProposal,
    activeProposals,
    unavailableProposals,
    proposals,
    bookingHistory,
    guardrails: evaluateGuardrails(req, now),
  };
}

/**
 * Backend-enforced Cancel & Reassign flow:
 * 1. Validates payload, role authorization, and mandatory cancellation reason.
 * 2. Enforces product guardrails (Client cap + 24h cutoff vs Admin override).
 * 3. Atomically marks BOOKED proposal CANCELLED and promotes an ACTIVE proposal to BOOKED.
 * 4. Appends immutable BookingHistory audit entries without overwriting prior bookings.
 */
export async function cancelAndReassignBooking({
  requirementId,
  cancelledProposalId,
  replacementProposalId,
  reason,
  actorRole,
  actorName,
}) {
  if (!mongoose.isValidObjectId(requirementId)) {
    throw new HttpError(400, 'INVALID_ID', 'Invalid requirement ID format.');
  }

  const normalizedRole = typeof actorRole === 'string' ? actorRole.trim().toUpperCase() : '';
  if (!normalizedRole || !ALLOWED_HEADER_ROLES.includes(normalizedRole)) {
    throw new HttpError(
      400,
      'INVALID_ACTOR_ROLE',
      `x-actor-role header must be one of: ${ALLOWED_HEADER_ROLES.join(', ')}.`
    );
  }

  if (normalizedRole !== 'CLIENT' && normalizedRole !== 'ADMIN') {
    throw new HttpError(
      403,
      'FORBIDDEN_ROLE',
      `Role '${normalizedRole}' is not permitted to cancel or reassign bookings. Only CLIENT (within guardrails) or ADMIN may trigger reassignments.`
    );
  }

  const trimmedReason = typeof reason === 'string' ? reason.trim() : '';
  if (trimmedReason.length < MIN_REASON_LENGTH) {
    throw new HttpError(
      400,
      'REASON_REQUIRED',
      `A mandatory cancellation reason of at least ${MIN_REASON_LENGTH} characters is required.`
    );
  }

  if (!replacementProposalId || !mongoose.isValidObjectId(replacementProposalId)) {
    throw new HttpError(
      400,
      'REPLACEMENT_REQUIRED',
      'A valid replacementProposalId is required.'
    );
  }

  if (cancelledProposalId && !mongoose.isValidObjectId(cancelledProposalId)) {
    throw new HttpError(400, 'INVALID_ID', 'Invalid cancelledProposalId format.');
  }

  const requirement = await EventRequirement.findById(requirementId);
  if (!requirement) {
    throw new HttpError(404, 'REQUIREMENT_NOT_FOUND', 'Event requirement not found.');
  }

  if (requirement.status !== 'BOOKED') {
    throw new HttpError(
      409,
      'INVALID_REQUIREMENT_STATE',
      `Cannot reassign a requirement in '${requirement.status}' status.`
    );
  }

  const [currentBooked, replacementCandidate] = await Promise.all([
    Proposal.findOne({ requirementId: requirement._id, status: 'BOOKED' }),
    Proposal.findById(replacementProposalId),
  ]);

  if (!currentBooked) {
    throw new HttpError(
      409,
      'NO_BOOKED_PROPOSAL',
      'No currently BOOKED professional exists on this requirement to cancel.'
    );
  }

  if (cancelledProposalId && currentBooked._id.toString() !== cancelledProposalId) {
    throw new HttpError(
      409,
      'STALE_BOOKED_PROPOSAL',
      'The specified proposal is no longer the currently BOOKED candidate.'
    );
  }

  if (!replacementCandidate) {
    throw new HttpError(404, 'REPLACEMENT_NOT_FOUND', 'Replacement proposal not found.');
  }

  if (replacementCandidate.requirementId.toString() !== requirement._id.toString()) {
    throw new HttpError(
      409,
      'CROSS_REQUIREMENT_PROPOSAL',
      'Replacement proposal does not belong to this event requirement.'
    );
  }

  if (replacementCandidate._id.equals(currentBooked._id)) {
    throw new HttpError(
      409,
      'SAME_PROPOSAL',
      'Cannot reassign to the same proposal that is being cancelled.'
    );
  }

  if (replacementCandidate.status !== 'ACTIVE') {
    throw new HttpError(
      409,
      'CANDIDATE_NOT_ACTIVE',
      `Blocked: '${replacementCandidate.professionalName}' has status '${replacementCandidate.status}'. Reassignment is strictly limited to remaining ACTIVE proposals.`
    );
  }

  // Enforce Product Guardrails
  const now = new Date();
  const guardrails = evaluateGuardrails(requirement, now);
  const overrideReasons = [];

  if (guardrails.isEventStarted) {
    if (normalizedRole === 'CLIENT') {
      throw new HttpError(
        403,
        'EVENT_ALREADY_STARTED',
        'Event start time has already passed. Client self-serve reassignments are locked.'
      );
    }
    overrideReasons.push('Bypassed post-start lock via Admin override');
  } else if (guardrails.isWithinCutoff) {
    if (normalizedRole === 'CLIENT') {
      throw new HttpError(
        403,
        'CUTOFF_WINDOW_LOCKED',
        `Last-minute guardrail: Reassignments within ${guardrails.cutoffHours} hours of event start (${guardrails.hoursUntilEvent.toFixed(1)}h remaining) are restricted to GoPratle Admin.`,
        { guardrails }
      );
    }
    overrideReasons.push(
      `Bypassed ${guardrails.cutoffHours}h cutoff window (${guardrails.hoursUntilEvent.toFixed(1)}h remaining)`
    );
  }

  if (guardrails.isCapReached) {
    if (normalizedRole === 'CLIENT') {
      throw new HttpError(
        409,
        'MAX_REASSIGNMENTS_REACHED',
        `Reassignment cap reached (${guardrails.reassignmentCount}/${guardrails.maxClientReassignments}). Client self-serve limit prevents infinite swapping; escalate to GoPratle Admin.`,
        { guardrails }
      );
    }
    overrideReasons.push(
      `Bypassed client reassignment cap (${guardrails.reassignmentCount}/${guardrails.maxClientReassignments})`
    );
  }

  // Step 1: Atomically mark the currently BOOKED proposal as CANCELLED
  const cancelledProposal = await Proposal.findOneAndUpdate(
    { _id: currentBooked._id, requirementId: requirement._id, status: 'BOOKED' },
    {
      $set: {
        status: 'CANCELLED',
        cancelledAt: now,
        cancellationReason: trimmedReason,
        cancelledByRole: normalizedRole,
      },
    },
    { new: true }
  );

  if (!cancelledProposal) {
    throw new HttpError(
      409,
      'CONCURRENT_MODIFICATION',
      'The currently booked proposal was modified concurrently. Please refresh and retry.'
    );
  }

  // Step 2: Atomically promote the ACTIVE replacement proposal to BOOKED (with compensation rollback)
  let newBookedProposal = null;
  try {
    newBookedProposal = await Proposal.findOneAndUpdate(
      { _id: replacementCandidate._id, requirementId: requirement._id, status: 'ACTIVE' },
      {
        $set: {
          status: 'BOOKED',
          bookedAt: now,
        },
      },
      { new: true }
    );
  } catch (err) {
    await restoreBookedProposal(currentBooked);
    if (err?.code === 11000) {
      throw new HttpError(
        409,
        'CONCURRENT_BOOKING_CONFLICT',
        'Another proposal was booked concurrently on this requirement.'
      );
    }
    throw err;
  }

  if (!newBookedProposal) {
    await restoreBookedProposal(currentBooked);
    throw new HttpError(
      409,
      'CANDIDATE_NO_LONGER_ACTIVE',
      'Replacement candidate is no longer ACTIVE. Reassignment rolled back.'
    );
  }

  // Step 3: Update requirement pointer & increment reassignment counter
  await EventRequirement.findByIdAndUpdate(requirement._id, {
    $set: { bookedProposalId: newBookedProposal._id },
    $inc: { reassignmentCount: 1 },
  });

  // Step 4: Append immutable audit trail entries (never overwrite prior records)
  const latestHistory = await BookingHistory.findOne({ requirementId: requirement._id })
    .sort({ sequence: -1 })
    .select('sequence')
    .lean();

  const nextSequence = (latestHistory?.sequence || 0) + 1;
  const resolvedActorName =
    (typeof actorName === 'string' && actorName.trim()) ||
    (normalizedRole === 'ADMIN' ? 'GoPratle Ops Admin' : requirement.clientName);

  const overrideDetails = overrideReasons.length > 0 ? overrideReasons.join('; ') : null;
  const isOverride = overrideReasons.length > 0;

  await BookingHistory.insertMany([
    {
      requirementId: requirement._id,
      sequence: nextSequence,
      eventType: 'CANCELLED',
      proposalId: cancelledProposal._id,
      professionalName: cancelledProposal.professionalName,
      quoteAmount: cancelledProposal.quoteAmount,
      reason: trimmedReason,
      relatedProposalId: newBookedProposal._id,
      relatedProfessionalName: newBookedProposal.professionalName,
      actorRole: normalizedRole,
      actorName: resolvedActorName,
      guardrailOverride: isOverride,
      overrideDetails,
      occurredAt: now,
    },
    {
      requirementId: requirement._id,
      sequence: nextSequence + 1,
      eventType: 'REASSIGNED',
      proposalId: newBookedProposal._id,
      professionalName: newBookedProposal.professionalName,
      quoteAmount: newBookedProposal.quoteAmount,
      reason: `Reassigned after ${cancelledProposal.professionalName} cancelled: ${trimmedReason}`,
      relatedProposalId: cancelledProposal._id,
      relatedProfessionalName: cancelledProposal.professionalName,
      actorRole: normalizedRole,
      actorName: resolvedActorName,
      guardrailOverride: isOverride,
      overrideDetails,
      occurredAt: now,
    },
  ]);

  const updatedRequirement = await getEnrichedRequirementById(requirement._id.toString());
  return {
    requirement: updatedRequirement,
    cancelledProposal: cancelledProposal.toObject(),
    newBookedProposal: newBookedProposal.toObject(),
    guardrailOverride: isOverride,
    overrideDetails,
  };
}

async function restoreBookedProposal(previousBooked) {
  await Proposal.findByIdAndUpdate(previousBooked._id, {
    $set: {
      status: 'BOOKED',
      bookedAt: previousBooked.bookedAt,
      cancelledAt: null,
      cancellationReason: null,
      cancelledByRole: null,
    },
  });
}
