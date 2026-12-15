'use client';

import { useState } from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  ShieldAlert,
  X,
} from 'lucide-react';
import type { ActorRole, EventRequirement, Proposal } from '@/types/booking';
import { ApiError, cancelAndReassign } from '@/lib/api';
import { formatCurrency } from '@/lib/format';
import { ProposalStatusBadge } from './StatusBadge';

const PRESET_REASONS = [
  'Booked professional reported medical/staffing emergency and withdrew.',
  'Vendor logistics/equipment failure before venue load-in.',
  'Professional double-booked and requested immediate release.',
];

interface CancelReassignModalProps {
  requirement: EventRequirement;
  actorRole: ActorRole;
  onClose: () => void;
  onSuccess: (updated: EventRequirement, message: string) => void;
}

export function CancelReassignModal({
  requirement,
  actorRole,
  onClose,
  onSuccess,
}: CancelReassignModalProps) {
  const booked = requirement.bookedProposal;
  const [selectedCandidateId, setSelectedCandidateId] = useState<string>(
    requirement.activeProposals[0]?._id || ''
  );
  const [reason, setReason] = useState('');
  const [allowUnavailableTest, setAllowUnavailableTest] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [apiError, setApiError] = useState<{
    status: number;
    code: string;
    message: string;
  } | null>(null);

  if (!booked) return null;

  const candidatePool: Proposal[] = allowUnavailableTest
    ? requirement.proposals.filter((p) => p._id !== booked._id)
    : requirement.activeProposals;

  const clientBlocked = actorRole === 'CLIENT' && !requirement.guardrails.canClientReassign;
  const professionalBlocked = actorRole === 'PROFESSIONAL';
  const adminWillOverride =
    actorRole === 'ADMIN' &&
    (requirement.guardrails.isWithinCutoff || requirement.guardrails.isCapReached);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setApiError(null);
    setSubmitting(true);

    try {
      const res = await cancelAndReassign({
        requirementId: requirement._id,
        cancelledProposalId: booked!._id,
        replacementProposalId: selectedCandidateId,
        reason,
        actorRole,
        actorName:
          actorRole === 'ADMIN'
            ? 'GoPratle Ops Admin'
            : actorRole === 'PROFESSIONAL'
              ? booked!.professionalName
              : requirement.clientName,
      });
      onSuccess(res.requirement, res.message);
    } catch (err) {
      if (err instanceof ApiError) {
        setApiError({
          status: err.status,
          code: err.code,
          message: err.message,
        });
      } else {
        setApiError({
          status: 500,
          code: 'NETWORK_ERROR',
          message: err instanceof Error ? err.message : 'Unexpected request failure',
        });
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Cancel & Reassign Booking
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">{requirement.title}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto p-6 space-y-5">
          {/* Actor & Guardrail Context Banner */}
          {professionalBlocked && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-800 flex gap-2.5">
              <Ban className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Role Guardrail: PROFESSIONAL cannot reassign</p>
                <p className="mt-0.5">
                  You can still submit below to verify the backend rejects this with{' '}
                  <code className="font-mono font-semibold">403 FORBIDDEN_ROLE</code>.
                </p>
              </div>
            </div>
          )}

          {clientBlocked && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 flex gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Client Guardrail Active</p>
                <p className="mt-0.5">{requirement.guardrails.clientBlockReason}</p>
                <p className="mt-1 text-amber-800">
                  Submit anyway to verify live backend enforcement (returns HTTP 403/409), or
                  switch the header role to <strong>ADMIN</strong> to escalate.
                </p>
              </div>
            </div>
          )}

          {adminWillOverride && (
            <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-3.5 text-xs text-indigo-900 flex gap-2.5">
              <ShieldAlert className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Admin Escalation Override Active</p>
                <p className="mt-0.5">
                  Submitting as <strong>ADMIN</strong> will bypass client self-serve limits and log
                  an explicit override flag in the immutable audit trail.
                </p>
              </div>
            </div>
          )}

          {/* Current BOOKED Professional */}
          <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-4">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-rose-700">
              Cancelling Current BOOKED Professional
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-slate-900">{booked.professionalName}</p>
                <p className="text-xs text-slate-600">{booked.specialty}</p>
              </div>
              <div className="text-right">
                <p className="text-sm font-bold text-slate-900">
                  {formatCurrency(booked.quoteAmount)}
                </p>
                <span className="text-[11px] text-rose-700 font-medium">
                  Will be marked CANCELLED
                </span>
              </div>
            </div>
          </div>

          {/* Mandatory Reason */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="cancellation-reason"
                className="text-xs font-semibold text-slate-800"
              >
                Mandatory Cancellation Reason <span className="text-rose-600">*</span>
              </label>
              <span className="text-[11px] text-slate-400">Min 5 characters</span>
            </div>
            <textarea
              id="cancellation-reason"
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Explain why the booked professional cancelled (recorded permanently in audit history)..."
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {PRESET_REASONS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setReason(preset)}
                  className="text-[11px] px-2.5 py-1 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 transition text-left"
                >
                  + {preset.slice(0, 46)}...
                </button>
              ))}
            </div>
          </div>

          {/* Replacement Selection */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-slate-800">
                Select Replacement Proposal ({requirement.activeProposals.length} ACTIVE)
              </span>
              {requirement.unavailableProposals.length > 0 && (
                <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={allowUnavailableTest}
                    onChange={(e) => setAllowUnavailableTest(e.target.checked)}
                    className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  Include unavailable proposals (test backend 409 block)
                </label>
              )}
            </div>

            {candidatePool.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
                No remaining ACTIVE proposals are available to reassign.
              </div>
            ) : (
              <div className="space-y-2">
                {candidatePool.map((candidate) => {
                  const isSelected = selectedCandidateId === candidate._id;
                  const delta = candidate.quoteAmount - booked.quoteAmount;
                  const isUnavailable = candidate.status !== 'ACTIVE';

                  return (
                    <label
                      key={candidate._id}
                      className={`flex items-start justify-between gap-3 rounded-xl border p-3.5 cursor-pointer transition ${
                        isSelected
                          ? isUnavailable
                            ? 'border-rose-400 bg-rose-50/50 ring-1 ring-rose-400'
                            : 'border-indigo-500 bg-indigo-50/50 ring-1 ring-indigo-500'
                          : 'border-slate-200 hover:border-slate-300 bg-white'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <input
                          type="radio"
                          name="replacementProposal"
                          value={candidate._id}
                          checked={isSelected}
                          onChange={() => setSelectedCandidateId(candidate._id)}
                          className="mt-1 text-indigo-600 focus:ring-indigo-500"
                        />
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-slate-900">
                              {candidate.professionalName}
                            </span>
                            <ProposalStatusBadge status={candidate.status} />
                          </div>
                          <p className="text-xs text-slate-600 mt-0.5">
                            {candidate.specialty} · ★ {candidate.rating} ({candidate.completedEvents}{' '}
                            events)
                          </p>
                          {candidate.coverNote && (
                            <p className="text-[11px] text-slate-500 mt-1">{candidate.coverNote}</p>
                          )}
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="text-sm font-bold text-slate-900">
                          {formatCurrency(candidate.quoteAmount)}
                        </div>
                        <div
                          className={`text-[11px] font-medium ${
                            delta > 0
                              ? 'text-amber-700'
                              : delta < 0
                                ? 'text-emerald-700'
                                : 'text-slate-500'
                          }`}
                        >
                          {delta === 0
                            ? 'Same quote'
                            : `${delta > 0 ? '+' : '-'}${formatCurrency(Math.abs(delta))} vs booked`}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          {/* Live Backend Error Banner */}
          {apiError && (
            <div className="rounded-xl border border-rose-300 bg-rose-50 p-4 text-xs text-rose-900">
              <div className="flex items-center gap-2 font-bold">
                <span className="px-2 py-0.5 rounded bg-rose-600 text-white font-mono">
                  HTTP {apiError.status}
                </span>
                <span className="font-mono">{apiError.code}</span>
              </div>
              <p className="mt-1.5 text-rose-800">{apiError.message}</p>
            </div>
          )}

          {/* Actions */}
          <div className="pt-2 flex items-center justify-end gap-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !selectedCandidateId}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-xs font-semibold text-white shadow-sm transition"
            >
              <CheckCircle2 className="w-4 h-4" />
              {submitting
                ? 'Enforcing & Reassigning...'
                : `Confirm Cancel & Reassign (${actorRole})`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
