'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  MapPin,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  ShieldAlert,
  Star,
  UserCheck,
  Users,
} from 'lucide-react';
import type { ActorRole, EventRequirement } from '@/types/booking';
import { fetchRequirements, resetDemoData } from '@/lib/api';
import { formatCurrency, formatDateTime, formatTimeRemaining } from '@/lib/format';
import { ProposalStatusBadge } from './StatusBadge';
import { AuditTrailTimeline } from './AuditTrailTimeline';
import { CancelReassignModal } from './CancelReassignModal';

const ROLE_DESCRIPTIONS: Record<ActorRole, string> = {
  CLIENT: 'Self-serve allowed up to 2 swaps & >24h before event start',
  ADMIN: 'GoPratle Ops: can override cap & <24h cutoff with audit logging',
  PROFESSIONAL: 'Read-only role: blocked (403) from reassigning bookings',
};

export function BookingDashboard() {
  const [requirements, setRequirements] = useState<EventRequirement[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [actorRole, setActorRole] = useState<ActorRole>('CLIENT');
  const [loading, setLoading] = useState(true);
  const [resetting, setResetting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const loadData = useCallback(async () => {
    try {
      setError(null);
      const data = await fetchRequirements();
      setRequirements(data);
      setSelectedId((prev) => {
        if (prev && data.some((r) => r._id === prev)) return prev;
        return data[0]?._id || '';
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load requirements from backend');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleResetDemo() {
    setResetting(true);
    setToast(null);
    try {
      await resetDemoData();
      const data = await fetchRequirements();
      setRequirements(data);
      setSelectedId(data[0]?._id || '');
      setToast('Demo database reset to initial 3 seeded requirements.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reset demo database');
    } finally {
      setResetting(false);
    }
  }

  function handleReassignSuccess(updated: EventRequirement, message: string) {
    setRequirements((prev) => prev.map((r) => (r._id === updated._id ? updated : r)));
    setIsModalOpen(false);
    setToast(message);
  }

  const selectedRequirement =
    requirements.find((r) => r._id === selectedId) || requirements[0] || null;

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Top Navigation & Persona Switcher */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white font-bold flex items-center justify-center shadow-sm">
              GP
            </div>
            <div>
              <h1 className="text-base font-bold text-slate-900 leading-tight">
                GoPratle Booking & Reassignment Console
              </h1>
              <p className="text-xs text-slate-500">
                Proposal-based vendor booking with backend-enforced guardrails & immutable audit logs
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Actor Role Switcher */}
            <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl border border-slate-200">
              <span className="text-[11px] font-semibold text-slate-500 px-2">Acting as:</span>
              {(['CLIENT', 'ADMIN', 'PROFESSIONAL'] as ActorRole[]).map((role) => (
                <button
                  key={role}
                  type="button"
                  onClick={() => setActorRole(role)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                    actorRole === role
                      ? role === 'ADMIN'
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : role === 'PROFESSIONAL'
                          ? 'bg-rose-600 text-white shadow-sm'
                          : 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {role}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleResetDemo}
              disabled={resetting}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition disabled:opacity-50"
            >
              <RotateCcw className={`w-3.5 h-3.5 ${resetting ? 'animate-spin' : ''}`} />
              Reset Seed Data
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* Product Guardrail Policy Strip */}
        <div className="rounded-2xl bg-gradient-to-r from-slate-900 to-indigo-950 text-white p-4 sm:p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-300 uppercase tracking-wider">
              <ShieldCheck className="w-4 h-4" />
              Backend-Enforced Guardrail Policy
            </div>
            <p className="text-sm font-medium text-white">
              Hybrid Model: Client Self-Serve (max 2 reassignments, &gt;24h before event start) +
              Admin Escalation Override
            </p>
            <p className="text-xs text-slate-300">{ROLE_DESCRIPTIONS[actorRole]}</p>
          </div>

          <div className="flex flex-wrap gap-2 text-xs shrink-0">
            <span className="px-3 py-1.5 rounded-xl bg-white/10 border border-white/15">
              400: Missing reason / bad ID
            </span>
            <span className="px-3 py-1.5 rounded-xl bg-white/10 border border-white/15">
              403: Role or &lt;24h cutoff
            </span>
            <span className="px-3 py-1.5 rounded-xl bg-white/10 border border-white/15">
              409: Cap reached or non-ACTIVE candidate
            </span>
          </div>
        </div>

        {/* Toast / Error Feedback */}
        {toast && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{toast}</span>
            </div>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="text-xs font-semibold text-emerald-700 hover:underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={loadData}
              className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700 hover:underline"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Retry
            </button>
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="h-36 rounded-2xl bg-white border border-slate-200 animate-pulse p-5"
              />
            ))}
          </div>
        ) : (
          <>
            {/* 3 Event Requirement Selector Cards */}
            <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {requirements.map((req) => {
                const isSelected = selectedRequirement?._id === req._id;
                return (
                  <button
                    key={req._id}
                    type="button"
                    onClick={() => setSelectedId(req._id)}
                    className={`text-left rounded-2xl border p-4 transition shadow-sm ${
                      isSelected
                        ? 'bg-white border-indigo-600 ring-2 ring-indigo-600/20'
                        : 'bg-white border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-indigo-600">
                        {req.category}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        {req.status}
                      </span>
                    </div>

                    <h2 className="mt-1.5 text-sm font-bold text-slate-900 line-clamp-2">
                      {req.title}
                    </h2>

                    <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-slate-400" />
                        {req.city}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 font-medium ${
                          req.guardrails.isWithinCutoff ? 'text-amber-700' : 'text-slate-600'
                        }`}
                      >
                        <CalendarClock className="w-3.5 h-3.5" />
                        {formatTimeRemaining(req.guardrails.hoursUntilEvent)}
                      </span>
                    </div>

                    <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                      <span className="text-slate-600 truncate max-w-[60%]">
                        Booked:{' '}
                        <strong className="text-slate-900">
                          {req.bookedProposal?.professionalName || 'None'}
                        </strong>
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md font-semibold text-[11px] ${
                          req.guardrails.isWithinCutoff
                            ? 'bg-amber-100 text-amber-800'
                            : req.guardrails.isCapReached
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {req.guardrails.reassignmentCount}/{req.guardrails.maxClientReassignments}{' '}
                        swaps
                      </span>
                    </div>
                  </button>
                );
              })}
            </section>

            {/* Selected Requirement Detail Workspace */}
            {selectedRequirement && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Left 7 cols: Booked Pro + All Proposals */}
                <div className="lg:col-span-7 space-y-6">
                  {/* Requirement Overview & Booked Spotlight */}
                  <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span className="font-semibold text-indigo-600">
                            {selectedRequirement.category}
                          </span>
                          <span>·</span>
                          <span>{selectedRequirement.city}</span>
                          <span>·</span>
                          <span>Client: {selectedRequirement.clientName}</span>
                        </div>
                        <h2 className="mt-1 text-lg font-bold text-slate-900">
                          {selectedRequirement.title}
                        </h2>
                        <p className="mt-1 text-xs text-slate-600">
                          {selectedRequirement.description}
                        </p>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="text-xs font-medium text-slate-500">Event Start</div>
                        <div className="text-xs font-bold text-slate-900">
                          {formatDateTime(selectedRequirement.eventStartTime)}
                        </div>
                        <div
                          className={`text-[11px] font-semibold mt-0.5 ${
                            selectedRequirement.guardrails.isWithinCutoff
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                          }`}
                        >
                          {formatTimeRemaining(selectedRequirement.guardrails.hoursUntilEvent)}
                        </div>
                      </div>
                    </div>

                    {/* Guardrail Status Pills */}
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <span
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border ${
                          selectedRequirement.guardrails.isCapReached
                            ? 'bg-rose-50 text-rose-800 border-rose-200'
                            : 'bg-slate-50 text-slate-700 border-slate-200'
                        }`}
                      >
                        Reassignments used: {selectedRequirement.guardrails.reassignmentCount} /{' '}
                        {selectedRequirement.guardrails.maxClientReassignments}
                      </span>

                      <span
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border ${
                          selectedRequirement.guardrails.isWithinCutoff
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        }`}
                      >
                        {selectedRequirement.guardrails.isWithinCutoff ? (
                          <>
                            <ShieldAlert className="w-3.5 h-3.5" />
                            Inside {selectedRequirement.guardrails.cutoffHours}h Cutoff (Admin Only)
                          </>
                        ) : (
                          <>
                            <ShieldCheck className="w-3.5 h-3.5" />
                            Outside {selectedRequirement.guardrails.cutoffHours}h Cutoff (Client
                            Eligible)
                          </>
                        )}
                      </span>
                    </div>

                    {/* Booked Professional Card */}
                    {selectedRequirement.bookedProposal ? (
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <UserCheck className="w-4 h-4 text-emerald-700" />
                            <span className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                              Currently Booked Professional
                            </span>
                          </div>
                          <div className="text-base font-bold text-slate-900">
                            {selectedRequirement.bookedProposal.professionalName}
                          </div>
                          <div className="text-xs text-slate-600 flex flex-wrap items-center gap-x-3 gap-y-1">
                            <span>{selectedRequirement.bookedProposal.specialty}</span>
                            <span className="inline-flex items-center gap-1">
                              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                              {selectedRequirement.bookedProposal.rating} (
                              {selectedRequirement.bookedProposal.completedEvents} events)
                            </span>
                          </div>
                        </div>

                        <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                          <div className="text-lg font-extrabold text-slate-900">
                            {formatCurrency(selectedRequirement.bookedProposal.quoteAmount)}
                          </div>
                          <button
                            type="button"
                            onClick={() => setIsModalOpen(true)}
                            className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold shadow-sm transition"
                          >
                            Cancel & Reassign
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
                        No currently booked professional.
                      </div>
                    )}
                  </section>

                  {/* Proposals Breakdown */}
                  <section className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                    <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
                      <div>
                        <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                          <Users className="w-4 h-4 text-slate-500" />
                          Submitted Proposals ({selectedRequirement.proposals.length})
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {selectedRequirement.activeProposals.length} remaining ACTIVE ·{' '}
                          {selectedRequirement.unavailableProposals.length} CANCELLED / REPLACED
                        </p>
                      </div>
                    </div>

                    <div className="divide-y divide-slate-100">
                      {selectedRequirement.proposals.map((proposal) => (
                        <div
                          key={proposal._id}
                          className={`p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3 ${
                            proposal.status === 'CANCELLED' || proposal.status === 'REPLACED'
                              ? 'bg-slate-50/70 opacity-85'
                              : ''
                          }`}
                        >
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-semibold text-slate-900">
                                {proposal.professionalName}
                              </span>
                              <ProposalStatusBadge status={proposal.status} />
                            </div>
                            <p className="text-xs text-slate-600">
                              {proposal.specialty} · ★ {proposal.rating} ({proposal.completedEvents}{' '}
                              events)
                            </p>
                            {proposal.coverNote && (
                              <p className="text-xs text-slate-500">{proposal.coverNote}</p>
                            )}
                            {proposal.status === 'CANCELLED' && proposal.cancellationReason && (
                              <p className="mt-1.5 text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5">
                                <strong>Cancelled ({proposal.cancelledByRole}):</strong>{' '}
                                {proposal.cancellationReason}
                              </p>
                            )}
                            {proposal.status === 'REPLACED' && (
                              <p className="mt-1.5 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                                Previously booked &amp; replaced — blocked from future reassignment.
                              </p>
                            )}
                          </div>

                          <div className="text-left sm:text-right shrink-0">
                            <div className="text-sm font-bold text-slate-900">
                              {formatCurrency(proposal.quoteAmount)}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {proposal.professionalEmail}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                </div>

                {/* Right 5 cols: Immutable Audit Trail */}
                <div className="lg:col-span-5">
                  <AuditTrailTimeline history={selectedRequirement.bookingHistory} />
                </div>
              </div>
            )}
          </>
        )}
      </main>

      {isModalOpen && selectedRequirement && (
        <CancelReassignModal
          requirement={selectedRequirement}
          actorRole={actorRole}
          onClose={() => setIsModalOpen(false)}
          onSuccess={handleReassignSuccess}
        />
      )}
    </div>
  );
}
