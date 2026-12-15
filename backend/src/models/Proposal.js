import mongoose from 'mongoose';

export const PROPOSAL_STATUSES = ['ACTIVE', 'BOOKED', 'CANCELLED', 'REPLACED'];

const proposalSchema = new mongoose.Schema(
  {
    requirementId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'EventRequirement',
      required: true,
      index: true,
    },
    professionalName: {
      type: String,
      required: true,
      trim: true,
    },
    professionalEmail: {
      type: String,
      required: true,
      trim: true,
    },
    specialty: {
      type: String,
      required: true,
      trim: true,
    },
    rating: {
      type: Number,
      default: 4.7,
      min: 1,
      max: 5,
    },
    completedEvents: {
      type: Number,
      default: 10,
      min: 0,
    },
    quoteAmount: {
      type: Number,
      required: true,
      min: 0,
    },
    currency: {
      type: String,
      default: 'INR',
      trim: true,
    },
    coverNote: {
      type: String,
      default: '',
      trim: true,
    },
    status: {
      type: String,
      enum: PROPOSAL_STATUSES,
      default: 'ACTIVE',
      required: true,
    },
    bookedAt: {
      type: Date,
      default: null,
    },
    cancelledAt: {
      type: Date,
      default: null,
    },
    cancellationReason: {
      type: String,
      default: null,
      trim: true,
    },
    cancelledByRole: {
      type: String,
      default: null,
    },
    replacedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    collection: 'proposals',
  }
);

// Guarantees at most one BOOKED proposal per EventRequirement at the database level.
proposalSchema.index(
  { requirementId: 1 },
  {
    unique: true,
    partialFilterExpression: { status: 'BOOKED' },
    name: 'unique_booked_proposal_per_requirement',
  }
);

export const Proposal = mongoose.models.Proposal || mongoose.model('Proposal', proposalSchema);
