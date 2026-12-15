import type { ActorRole, EventRequirement } from '@/types/booking';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001';

export class ApiError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function handleResponse<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = data?.error || {};
    throw new ApiError(
      res.status,
      err.code || `HTTP_${res.status}`,
      err.message || `Request failed with status ${res.status}`,
      err.details
    );
  }
  return data as T;
}

export async function fetchRequirements(): Promise<EventRequirement[]> {
  const res = await fetch(`${API_BASE}/api/requirements`, {
    cache: 'no-store',
  });
  const data = await handleResponse<{ requirements: EventRequirement[] }>(res);
  return data.requirements;
}

export async function cancelAndReassign(params: {
  requirementId: string;
  cancelledProposalId?: string;
  replacementProposalId: string;
  reason: string;
  actorRole: ActorRole;
  actorName?: string;
}): Promise<{
  message: string;
  requirement: EventRequirement;
  guardrailOverride: boolean;
  overrideDetails: string | null;
}> {
  const res = await fetch(
    `${API_BASE}/api/requirements/${params.requirementId}/cancel-and-reassign`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-actor-role': params.actorRole,
        ...(params.actorName ? { 'x-actor-name': params.actorName } : {}),
      },
      body: JSON.stringify({
        cancelledProposalId: params.cancelledProposalId,
        replacementProposalId: params.replacementProposalId,
        reason: params.reason,
      }),
    }
  );
  return handleResponse(res);
}

export async function resetDemoData(): Promise<{ message: string }> {
  const res = await fetch(`${API_BASE}/api/seed/reset`, {
    method: 'POST',
  });
  return handleResponse(res);
}
