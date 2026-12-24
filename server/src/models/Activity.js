import mongoose from 'mongoose';

export const ACTIVITY_TYPES = [
  'LEAD_CREATED',
  'LEAD_UPDATED',
  'STATUS_CHANGED',
  'LEAD_ASSIGNED',
  'LEAD_ARCHIVED',
  'LEAD_RESTORED',
  'DEAL_CREATED',
  'DEAL_UPDATED',
  'DEAL_WON',
  'DEAL_LOST',
  'CUSTOMER_CONVERTED',
  'NOTE_CREATED',
  'TASK_CREATED',
  'TASK_COMPLETED',
  'TASK_RESCHEDULED',
  'TASK_UPDATED',
  'USER_CREATED',
];

// Append-only audit trail: no update/delete API exists for this collection,
// and actors/timestamps always come from the verified session + server clock.
const activitySchema = new mongoose.Schema(
  {
    leadId: { type: mongoose.Schema.Types.ObjectId, ref: 'Lead', default: null },
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    type: { type: String, enum: ACTIVITY_TYPES, required: true },
    summary: { type: String, trim: true, maxlength: 300, default: '' },
    meta: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

activitySchema.index({ leadId: 1, createdAt: -1 });
activitySchema.index({ createdAt: -1 });

export const Activity = mongoose.models.Activity || mongoose.model('Activity', activitySchema);
