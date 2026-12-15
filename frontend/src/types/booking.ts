export type ActorRole = 'CLIENT' | 'ADMIN' | 'PROFESSIONAL';

export type ProposalStatus = 'ACTIVE' | 'BOOKED' | 'CANCELLED' | 'REPLACED';

export type RequirementStatus = 'OPEN' | 'BOOKED' | 'COMPLETED' | 'CANCELLED';

export type AuditEventType = 'INITIAL_BOOKING' | 'CANCELLED' | 'REASSIGNED' | 'REPLACED';

export interface Proposal {
  _id: string;
  requirementId: string;
  professionalName: string;
  professionalEmail: string;
  specialty: string;
  rating: number;
  completedEvents: number;
  quoteAmount: number;
  currency: string;
  coverNote: string;
  status: ProposalStatus;
  bookedAt: string | null;
  cancelledAt: string | null;
  cancellationReason: string | null;
  cancelledByRole: string | null;
  replacedAt: string | null;
}

export interface BookingHistoryEntry {
  _id: string;
  requirementId: string;
  sequence: number;
  eventType: AuditEventType;
  proposalId: string;
  professionalName: string;
  quoteAmount: number;
  reason: string | null;
  relatedProposalId: string | null;
  relatedProfessionalName: string | null;
  actorRole: 'CLIENT' | 'ADMIN' | 'SYSTEM';
  actorName: string;
  guardrailOverride: boolean;
  overrideDetails: string | null;
  occurredAt: string;
}

export interface GuardrailsSummary {
  maxClientReassignments: number;
  reassignmentCount: number;
  remainingClientReassignments: number;
  isCapReached: boolean;
  cutoffHours: number;
  hoursUntilEvent: number;
  isWithinCutoff: boolean;
  isEventStarted: boolean;
  canClientReassign: boolean;
  clientBlockCode: string | null;
  clientBlockReason: string | null;
}

export interface EventRequirement {
  _id: string;
  title: string;
  category: string;
  city: string;
  description: string;
  clientName: string;
  eventStartTime: string;
  status: RequirementStatus;
  bookedProposalId: string | null;
  reassignmentCount: number;
  maxClientReassignments: number;
  cutoffHours: number;
  bookedProposal: Proposal | null;
  activeProposals: Proposal[];
  unavailableProposals: Proposal[];
  proposals: Proposal[];
  bookingHistory: BookingHistoryEntry[];
  guardrails: GuardrailsSummary;
}
