const mongoose = require('mongoose');

const fileSchema = new mongoose.Schema(
  {
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    milestoneId: { type: mongoose.Schema.Types.ObjectId, ref: 'Milestone', default: null },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true }, // the original name, for display only
    size: { type: Number, required: true },
    mimeType: { type: String, required: true },
    path: { type: String, required: true }, // random name on disk, never the original name
  },
  { timestamps: true, toJSON: { virtuals: true } }
);

fileSchema.virtual('uploader', {
  ref: 'User',
  localField: 'uploadedBy',
  foreignField: '_id',
  justOne: true,
});

module.exports = mongoose.model('File', fileSchema);