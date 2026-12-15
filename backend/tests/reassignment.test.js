import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import { connectDB } from '../src/config/db.js';
import { createApp } from '../src/index.js';
import { resetAndSeedDatabase } from '../src/services/seedService.js';
import { BookingHistory } from '../src/models/BookingHistory.js';

const TEST_MONGO_URI =
  process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/gopratle_bookings_test';

let server;
let baseUrl;

async function api(path, options = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  const body = await res.json();
  return { status: res.status, body };
}

describe('GoPratle Cancel & Reassign Backend Guardrails', () => {
  before(async () => {
    await connectDB(TEST_MONGO_URI);
    const app = createApp();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  beforeEach(async () => {
    await resetAndSeedDatabase();
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  it('seeds 3 requirements with 4-6 proposals each and full booking history', async () => {
    const { status, body } = await api('/api/requirements');
    assert.equal(status, 200);
    assert.equal(body.requirements.length, 3);

    for (const req of body.requirements) {
      assert.ok(req.proposals.length >= 4 && req.proposals.length <= 6);
      assert.ok(req.bookedProposal, 'Expected an initially BOOKED proposal');
      assert.ok(req.activeProposals.length >= 3);
      assert.ok(req.bookingHistory.length >= 1);
    }

    const allStatuses = new Set(
      body.requirements.flatMap((r) => r.proposals.map((p) => p.status))
    );
    assert.deepEqual(
      [...allStatuses].sort(),
      ['ACTIVE', 'BOOKED', 'CANCELLED', 'REPLACED']
    );
  });

  it('returns 400 when actor role header is missing or cancellation reason is blank', async () => {
    const { body: list } = await api('/api/requirements');
    const req1 = list.requirements.find((r) => r.city === 'Bengaluru');
    const candidate = req1.activeProposals[0];

    const missingRole = await api(`/api/requirements/${req1._id}/cancel-and-reassign`, {
      method: 'POST',
      body: JSON.stringify({
        replacementProposalId: candidate._id,
        reason: 'Vendor unavailable due to flight delay',
      }),
    });
    assert.equal(missingRole.status, 400);
    assert.equal(missingRole.body.error.code, 'INVALID_ACTOR_ROLE');

    const blankReason = await api(`/api/requirements/${req1._id}/cancel-and-reassign`, {
      method: 'POST',
      headers: { 'x-actor-role': 'CLIENT' },
      body: JSON.stringify({
        replacementProposalId: candidate._id,
        reason: '   ',
      }),
    });
    assert.equal(blankReason.status, 400);
    assert.equal(blankReason.body.error.code, 'REASON_REQUIRED');
  });

  it('returns 403 when a PROFESSIONAL attempts to trigger reassignment', async () => {
    const { body: list } = await api('/api/requirements');
    const req1 = list.requirements.find((r) => r.city === 'Bengaluru');
    const candidate = req1.activeProposals[0];

    const res = await api(`/api/requirements/${req1._id}/cancel-and-reassign`, {
      method: 'POST',
      headers: { 'x-actor-role': 'PROFESSIONAL' },
      body: JSON.stringify({
        replacementProposalId: candidate._id,
        reason: 'Professional trying to self-reassign',
      }),
    });

    assert.equal(res.status, 403);
    assert.equal(res.body.error.code, 'FORBIDDEN_ROLE');
  });

  it('returns 403 when CLIENT attempts reassignment inside the 24h cutoff window, while ADMIN can override', async () => {
    const { body: list } = await api('/api/requirements');
    const mumbaiReq = list.requirements.find((r) => r.city === 'Mumbai');
    const candidate = mumbaiReq.activeProposals[0];

    const clientAttempt = await api(`/api/requirements/${mumbaiReq._id}/cancel-and-reassign`, {
      method: 'POST',
      headers: { 'x-actor-role': 'CLIENT' },
      body: JSON.stringify({
        replacementProposalId: candidate._id,
        reason: 'Lead violinist fell ill 10 hours before dinner',
      }),
    });
    assert.equal(clientAttempt.status, 403);
    assert.equal(clientAttempt.body.error.code, 'CUTOFF_WINDOW_LOCKED');

    const adminOverride = await api(`/api/requirements/${mumbaiReq._id}/cancel-and-reassign`, {
      method: 'POST',
      headers: { 'x-actor-role': 'ADMIN' },
      body: JSON.stringify({
        replacementProposalId: candidate._id,
        reason: 'Emergency Ops swap: violinist hospitalized 10h before start',
      }),
    });
    assert.equal(adminOverride.status, 200);
    assert.equal(adminOverride.body.guardrailOverride, true);
    assert.equal(adminOverride.body.newBookedProposal._id, candidate._id);
    assert.equal(adminOverride.body.requirement.bookingHistory.length, 3);
    assert.equal(adminOverride.body.requirement.bookingHistory[2].guardrailOverride, true);
  });

  it('returns 409 when selecting CANCELLED, REPLACED, or already BOOKED candidates', async () => {
    const { body: list } = await api('/api/requirements');
    const jaipurReq = list.requirements.find((r) => r.city === 'Jaipur');
    const cancelledPro = jaipurReq.proposals.find((p) => p.status === 'CANCELLED');
    const replacedPro = jaipurReq.proposals.find((p) => p.status === 'REPLACED');
    const bookedPro = jaipurReq.bookedProposal;

    for (const badCandidate of [cancelledPro, replacedPro]) {
      const res = await api(`/api/requirements/${jaipurReq._id}/cancel-and-reassign`, {
        method: 'POST',
        headers: { 'x-actor-role': 'ADMIN' },
        body: JSON.stringify({
          replacementProposalId: badCandidate._id,
          reason: 'Attempting to pick an unavailable candidate',
        }),
      });
      assert.equal(res.status, 409);
      assert.equal(res.body.error.code, 'CANDIDATE_NOT_ACTIVE');
    }

    const sameProRes = await api(`/api/requirements/${jaipurReq._id}/cancel-and-reassign`, {
      method: 'POST',
      headers: { 'x-actor-role': 'ADMIN' },
      body: JSON.stringify({
        replacementProposalId: bookedPro._id,
        reason: 'Attempting to pick currently booked candidate',
      }),
    });
    assert.equal(sameProRes.status, 409);
    assert.equal(sameProRes.body.error.code, 'SAME_PROPOSAL');
  });

  it('enforces max 2 client reassignments (409 on 3rd) and preserves immutable audit history', async () => {
    const { body: list } = await api('/api/requirements');
    const blrReq = list.requirements.find((r) => r.city === 'Bengaluru');

    const originalBooked = blrReq.bookedProposal;
    const [firstReplacement, secondReplacement, thirdReplacement] = blrReq.activeProposals;

    // 1st client reassignment -> 200 OK
    const swap1 = await api(`/api/requirements/${blrReq._id}/cancel-and-reassign`, {
      method: 'POST',
      headers: { 'x-actor-role': 'CLIENT' },
      body: JSON.stringify({
        cancelledProposalId: originalBooked._id,
        replacementProposalId: firstReplacement._id,
        reason: 'Primary AV vendor truck breakdown on highway',
      }),
    });
    assert.equal(swap1.status, 200);
    assert.equal(swap1.body.cancelledProposal.status, 'CANCELLED');
    assert.equal(
      swap1.body.cancelledProposal.cancellationReason,
      'Primary AV vendor truck breakdown on highway'
    );
    assert.equal(swap1.body.newBookedProposal._id, firstReplacement._id);
    assert.equal(swap1.body.requirement.reassignmentCount, 1);

    // 2nd client reassignment -> 200 OK
    const swap2 = await api(`/api/requirements/${blrReq._id}/cancel-and-reassign`, {
      method: 'POST',
      headers: { 'x-actor-role': 'CLIENT' },
      body: JSON.stringify({
        replacementProposalId: secondReplacement._id,
        reason: 'Lumina crew pulled into emergency government summit',
      }),
    });
    assert.equal(swap2.status, 200);
    assert.equal(swap2.body.requirement.reassignmentCount, 2);

    // 3rd client reassignment -> blocked with 409 MAX_REASSIGNMENTS_REACHED
    const swap3 = await api(`/api/requirements/${blrReq._id}/cancel-and-reassign`, {
      method: 'POST',
      headers: { 'x-actor-role': 'CLIENT' },
      body: JSON.stringify({
        replacementProposalId: thirdReplacement._id,
        reason: 'Client wants to swap a 3rd time for lower quote',
      }),
    });
    assert.equal(swap3.status, 409);
    assert.equal(swap3.body.error.code, 'MAX_REASSIGNMENTS_REACHED');

    // Verify full immutable audit trail preserved all 5 entries (1 initial + 2*(cancel+reassign))
    const { body: afterDetail } = await api(`/api/requirements/${blrReq._id}`);
    const history = afterDetail.requirement.bookingHistory;
    assert.equal(history.length, 5);
    assert.equal(history[0].eventType, 'INITIAL_BOOKING');
    assert.equal(history[0].professionalName, originalBooked.professionalName);
    assert.equal(history[1].eventType, 'CANCELLED');
    assert.equal(history[1].reason, 'Primary AV vendor truck breakdown on highway');
    assert.equal(history[2].eventType, 'REASSIGNED');
    assert.equal(history[2].professionalName, firstReplacement.professionalName);
    assert.equal(history[3].eventType, 'CANCELLED');
    assert.equal(history[4].eventType, 'REASSIGNED');
    assert.equal(history[4].professionalName, secondReplacement.professionalName);
  });

  it('blocks direct updates or deletes on BookingHistory records', async () => {
    await assert.rejects(
      () => BookingHistory.updateOne({}, { $set: { reason: 'tampered' } }),
      /immutable/i
    );
    await assert.rejects(
      () => BookingHistory.deleteOne({}),
      /immutable/i
    );
  });
});
