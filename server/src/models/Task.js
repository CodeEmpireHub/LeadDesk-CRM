import mongoose from 'mongoose';

const taskSchema = new mongoose.Schema(
  {
    leadId: { type: mongoose.Schema.Types.ObjectId, ref: 'Lead', required: true },
    // Snapshot only; access is derived from the lead's current owner.
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    title: { type: String, required: true, trim: true, minlength: 1, maxlength: 200 },
    dueAt: { type: Date, required: true },
    status: { type: String, enum: ['PENDING', 'COMPLETED'], default: 'PENDING' },
    completedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

taskSchema.index({ ownerId: 1, status: 1, dueAt: 1 });
taskSchema.index({ leadId: 1, status: 1, dueAt: 1 });

export const Task = mongoose.models.Task || mongoose.model('Task', taskSchema);
