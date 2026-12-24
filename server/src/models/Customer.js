import mongoose from 'mongoose';

const customerSchema = new mongoose.Schema(
  {
    // Exactly one customer per converted lead (unique -> concurrent wins cannot duplicate).
    leadId: { type: mongoose.Schema.Types.ObjectId, ref: 'Lead', required: true, unique: true },
    name: { type: String, required: true, trim: true, maxlength: 150 },
    company: { type: String, trim: true, default: '', maxlength: 150 },
    email: { type: String, trim: true, lowercase: true, default: '' },
    phone: { type: String, trim: true, default: '' },
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    convertedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

customerSchema.index({ ownerId: 1, convertedAt: -1 });

export const Customer = mongoose.models.Customer || mongoose.model('Customer', customerSchema);
