import { Router } from 'express';
import {
  cancelAndReassignBooking,
  getEnrichedRequirementById,
  listEnrichedRequirements,
} from '../services/reassignmentService.js';

const router = Router();

router.get('/', async (_req, res, next) => {
  try {
    const requirements = await listEnrichedRequirements();
    res.json({ requirements });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const requirement = await getEnrichedRequirementById(req.params.id);
    res.json({ requirement });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/cancel-and-reassign', async (req, res, next) => {
  try {
    const actorRole = req.header('x-actor-role');
    const actorName = req.header('x-actor-name');
    const { cancelledProposalId, replacementProposalId, reason } = req.body || {};

    const result = await cancelAndReassignBooking({
      requirementId: req.params.id,
      cancelledProposalId,
      replacementProposalId,
      reason,
      actorRole,
      actorName,
    });

    res.status(200).json({
      message: `Cancelled ${result.cancelledProposal.professionalName} and reassigned to ${result.newBookedProposal.professionalName}.`,
      ...result,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
