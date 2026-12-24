import mongoose from 'mongoose';

export const LEAD_STATUSES = ['NEW', 'CONTACTED', 'QUALIFIED', 'PROPOSAL', 'WON', 'LOST'];
export const LEAD_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH'];
export const LEAD_SOURCES = ['WEBSITE', 'REFERRAL', 'EMAIL', 'PHONE', 'OTHER'];
export const TERMINAL_STATUSES = ['WON', 'LOST'];

const leadSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 1, maxlength: 150 },
    company: { type: String, trim: true, default: '', maxlength: 150 },
    // Email is normalized (trim/lowercase) and omitted entirely when absent so
    // the sparse unique index does not create false "null duplicates".
    email: { type: String, trim: true, lowercase: true, maxlength: 254 },
    phone: { type: String, trim: true, default: '', maxlength: 30 },
    source: { type: String, enum: LEAD_SOURCES, default: 'OTHER' },
    status: { type: String, enum: LEAD_STATUSES, default: 'NEW' },
    priority: { type: String, enum: LEAD_PRIORITIES, default: 'MEDIUM' },
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // Money is stored as integer paise (INR) - never floating point rupees.
    estimatedValuePaise: { type: Number, default: 0, min: 0 },
    closedAt: { type: Date, default: null },
    lostReason: { type: String, trim: true, default: '', maxlength: 500 },
    archivedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

leadSchema.index({ email: 1 }, { unique: true, sparse: true, name: 'leads_email_unique' });
leadSchema.index({ ownerId: 1, status: 1, archivedAt: 1, createdAt: -1 });
leadSchema.index({ createdAt: -1 });

export const Lead = mongoose.models.Lead || mongoose.model('Lead', leadSchema);
