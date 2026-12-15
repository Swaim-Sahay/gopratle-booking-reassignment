import mongoose from 'mongoose';

export const REQUIREMENT_STATUSES = ['OPEN', 'BOOKED', 'COMPLETED', 'CANCELLED'];

const eventRequirementSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },
    category: {
      type: String,
      required: true,
      trim: true,
    },
    city: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      default: '',
      trim: true,
    },
    clientName: {
      type: String,
      required: true,
      trim: true,
    },
    eventStartTime: {
      type: Date,
      required: true,
    },
    status: {
      type: String,
      enum: REQUIREMENT_STATUSES,
      default: 'BOOKED',
      required: true,
    },
    bookedProposalId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Proposal',
      default: null,
    },
    reassignmentCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    maxClientReassignments: {
      type: Number,
      default: 2,
      min: 0,
    },
    cutoffHours: {
      type: Number,
      default: 24,
      min: 0,
    },
  },
  {
    timestamps: true,
    collection: 'event_requirements',
  }
);

export const EventRequirement =
  mongoose.models.EventRequirement || mongoose.model('EventRequirement', eventRequirementSchema);
