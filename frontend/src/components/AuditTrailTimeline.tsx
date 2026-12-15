import { ShieldAlert, ArrowRight, Lock } from 'lucide-react';
import type { BookingHistoryEntry } from '@/types/booking';
import { formatCurrency, formatDateTime } from '@/lib/format';
import { AuditEventBadge } from './StatusBadge';

export function AuditTrailTimeline({ history }: { history: BookingHistoryEntry[] }) {
  return (
    <section className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3 bg-slate-50/70">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <Lock className="w-4 h-4 text-slate-500" />
            Immutable Booking Audit Trail
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Append-only ledger preserving original bookings, cancellations with reasons, and replacements.
          </p>
        </div>
        <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
          {history.length} {history.length === 1 ? 'record' : 'records'}
        </span>
      </div>

      <div className="p-5">
        {history.length === 0 ? (
          <p className="text-sm text-slate-500">No booking history recorded yet.</p>
        ) : (
          <ol className="relative border-l-2 border-slate-200 ml-3 space-y-5">
            {history.map((entry) => (
              <li key={entry._id} className="pl-6 relative">
                <span
                  className={`absolute -left-[9px] top-1 w-4 h-4 rounded-full border-2 border-white shadow-sm ${
                    entry.eventType === 'INITIAL_BOOKING'
                      ? 'bg-emerald-500'
                      : entry.eventType === 'CANCELLED'
                        ? 'bg-rose-500'
                        : entry.eventType === 'REPLACED'
                          ? 'bg-amber-500'
                          : 'bg-indigo-600'
                  }`}
                />

                <div className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-mono text-slate-400">#{entry.sequence}</span>
                      <AuditEventBadge eventType={entry.eventType} />
                      <span className="text-sm font-semibold text-slate-900">
                        {entry.professionalName}
                      </span>
                      <span className="text-xs font-medium text-slate-600">
                        ({formatCurrency(entry.quoteAmount)})
                      </span>
                    </div>
                    <span className="text-xs text-slate-500">
                      {formatDateTime(entry.occurredAt)}
                    </span>
                  </div>

                  {entry.relatedProfessionalName && (
                    <div className="mt-2 flex items-center gap-1.5 text-xs text-slate-700">
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      {entry.eventType === 'CANCELLED' || entry.eventType === 'REPLACED' ? (
                        <span>
                          Replaced by{' '}
                          <strong className="font-semibold text-slate-900">
                            {entry.relatedProfessionalName}
                          </strong>
                        </span>
                      ) : (
                        <span>
                          Replaces{' '}
                          <strong className="font-semibold text-slate-900">
                            {entry.relatedProfessionalName}
                          </strong>
                        </span>
                      )}
                    </div>
                  )}

                  {entry.reason && (
                    <p className="mt-2 text-xs text-slate-700 bg-white rounded-lg px-3 py-2 border border-slate-200/70">
                      <span className="font-semibold text-slate-800">Reason: </span>
                      {entry.reason}
                    </p>
                  )}

                  <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                    <span>
                      Actor:{' '}
                      <strong className="text-slate-700">
                        {entry.actorName} ({entry.actorRole})
                      </strong>
                    </span>

                    {entry.guardrailOverride && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 font-medium">
                        <ShieldAlert className="w-3 h-3" />
                        Admin Override: {entry.overrideDetails}
                      </span>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}
