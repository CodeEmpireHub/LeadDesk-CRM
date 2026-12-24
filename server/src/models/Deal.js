import mongoose from 'mongoose';

export const DEAL_STAGES = ['OPEN', 'WON', 'LOST'];

const dealSchema = new mongoose.Schema(
  {
    // One deal per lead in v1 (unique leadId).
    leadId: { type: mongoose.Schema.Types.ObjectId, ref: 'Lead', required: true, unique: true },
    customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', default: null },
    title: { type: String, required: true, trim: true, minlength: 1, maxlength: 200 },
    amountPaise: { type: Number, required: true, min: 1 },
    stage: { type: String, enum: DEAL_STAGES, default: 'OPEN' },
    wonAt: { type: Date, default: null },
    lostReason: { type: String, trim: true, default: '', maxlength: 500 },
    // Snapshot of the lead owner at write time. Access is always re-derived
    // from the lead's current owner, so this can never leak access.
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

dealSchema.index({ stage: 1, wonAt: -1 });
dealSchema.index({ ownerId: 1, stage: 1 });

export const Deal = mongoose.models.Deal || mongoose.model('Deal', dealSchema);
