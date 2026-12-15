import mongoose from 'mongoose';

export const AUDIT_EVENT_TYPES = ['INITIAL_BOOKING', 'CANCELLED', 'REASSIGNED', 'REPLACED'];
export const ACTOR_ROLES = ['CLIENT', 'ADMIN', 'SYSTEM'];

const bookingHistorySchema = new mongoose.Schema(
  {
    requirementId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'EventRequirement',
      required: true,
      index: true,
      immutable: true,
    },
    sequence: {
      type: Number,
      required: true,
      min: 1,
      immutable: true,
    },
    eventType: {
      type: String,
      enum: AUDIT_EVENT_TYPES,
      required: true,
      immutable: true,
    },
    proposalId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Proposal',
      required: true,
      immutable: true,
    },
    professionalName: {
      type: String,
      required: true,
      trim: true,
      immutable: true,
    },
    quoteAmount: {
      type: Number,
      required: true,
      min: 0,
      immutable: true,
    },
    reason: {
      type: String,
      default: null,
      trim: true,
      immutable: true,
    },
    relatedProposalId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Proposal',
      default: null,
      immutable: true,
    },
    relatedProfessionalName: {
      type: String,
      default: null,
      trim: true,
      immutable: true,
    },
    actorRole: {
      type: String,
      enum: ACTOR_ROLES,
      required: true,
      immutable: true,
    },
    actorName: {
      type: String,
      required: true,
      trim: true,
      immutable: true,
    },
    guardrailOverride: {
      type: Boolean,
      default: false,
      immutable: true,
    },
    overrideDetails: {
      type: String,
      default: null,
      trim: true,
      immutable: true,
    },
    occurredAt: {
      type: Date,
      default: Date.now,
      required: true,
      immutable: true,
    },
  },
  {
    timestamps: false,
    collection: 'booking_histories',
  }
);

bookingHistorySchema.index({ requirementId: 1, sequence: 1 }, { unique: true });

// Enforce append-only immutability at the Mongoose model layer.
const blockMutation = function (next) {
  next(new Error('BookingHistory records are immutable and cannot be modified or deleted.'));
};

for (const hook of [
  'updateOne',
  'updateMany',
  'findOneAndUpdate',
  'findByIdAndUpdate',
  'replaceOne',
  'findOneAndReplace',
  'deleteOne',
  'deleteMany',
  'findOneAndDelete',
  'findByIdAndDelete',
]) {
  bookingHistorySchema.pre(hook, blockMutation);
}

export const BookingHistory =
  mongoose.models.BookingHistory || mongoose.model('BookingHistory', bookingHistorySchema);
