import type { AuditEventType, ProposalStatus } from '@/types/booking';

const PROPOSAL_STYLES: Record<ProposalStatus, string> = {
  BOOKED: 'bg-emerald-50 text-emerald-700 border-emerald-200 ring-1 ring-emerald-600/10',
  ACTIVE: 'bg-sky-50 text-sky-700 border-sky-200 ring-1 ring-sky-600/10',
  CANCELLED: 'bg-rose-50 text-rose-700 border-rose-200 ring-1 ring-rose-600/10',
  REPLACED: 'bg-amber-50 text-amber-800 border-amber-200 ring-1 ring-amber-600/10',
};

const AUDIT_STYLES: Record<AuditEventType, string> = {
  INITIAL_BOOKING: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  CANCELLED: 'bg-rose-100 text-rose-800 border-rose-200',
  REASSIGNED: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  REPLACED: 'bg-amber-100 text-amber-800 border-amber-200',
};

export function ProposalStatusBadge({ status }: { status: ProposalStatus }) {
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${PROPOSAL_STYLES[status]}`}
    >
      {status}
    </span>
  );
}

export function AuditEventBadge({ eventType }: { eventType: AuditEventType }) {
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold border ${AUDIT_STYLES[eventType]}`}
    >
      {eventType.replace('_', ' ')}
    </span>
  );
}
