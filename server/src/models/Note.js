import mongoose from 'mongoose';

const noteSchema = new mongoose.Schema(
  {
    leadId: { type: mongoose.Schema.Types.ObjectId, ref: 'Lead', required: true },
    authorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // Plain text only. React escapes it on render; never render as HTML.
    body: { type: String, required: true, trim: true, minlength: 1, maxlength: 2000 },
  },
  { timestamps: true }
);

noteSchema.index({ leadId: 1, createdAt: -1 });

export const Note = mongoose.models.Note || mongoose.model('Note', noteSchema);
