const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const File = require('../models/File');
const Milestone = require('../models/Milestone');
const { UPLOAD_DIR, matchesSignature } = require('../services/uploadConfig');
const { record } = require('../services/audit');

function safeName(name) {
  return path
    .basename(name || 'file')
    .replace(/[\u0000-\u001f\u007f\\/:*?"<>|]/g, '_')
    .slice(0, 150);
}

async function removeFromDisk(filename) {
  try {
    await fs.promises.unlink(path.join(UPLOAD_DIR, path.basename(filename)));
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }
}

async function list(req, res) {
  const files = await File.find({ projectId: req.project._id })
    .populate('uploader', 'email role')
    .sort({ createdAt: -1 });
  res.json({ files });
}

async function upload(req, res) {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
  const stored = req.file.filename;

  try {
    // 1. The real content must match the claimed type
    if (!(await matchesSignature(req.file.path, req.file.mimetype))) {
      await removeFromDisk(stored);
      return res.status(415).json({ error: 'File content does not match its type' });
    }

    // 2. An optional milestone must belong to this project
    let milestoneId = null;
    if (req.body.milestoneId) {
      const ok =
        mongoose.isValidObjectId(req.body.milestoneId) &&
        (await Milestone.exists({ _id: req.body.milestoneId, projectId: req.project._id }));
      if (!ok) {
        await removeFromDisk(stored);
        return res.status(400).json({ error: 'Milestone not found in this project' });
      }
      milestoneId = req.body.milestoneId;
    }

    const file = await File.create({
      projectId: req.project._id,
      milestoneId,
      uploadedBy: req.user.id,
      name: safeName(req.file.originalname),
      size: req.file.size,
      mimeType: req.file.mimetype,
      path: stored,
    });
    res.status(201).json({ file });
  } catch (err) {
    await removeFromDisk(stored).catch(() => {});
    throw err;
  }
}

async function download(req, res) {
  if (!mongoose.isValidObjectId(req.params.fileId)) {
    return res.status(404).json({ error: 'File not found' });
  }
  const file = await File.findOne({ _id: req.params.fileId, projectId: req.project._id });
  if (!file) return res.status(404).json({ error: 'File not found' });

  // "attachment" makes the browser save the file instead of opening it
  res.download(path.join(UPLOAD_DIR, path.basename(file.path)), file.name, (err) => {
    if (err && !res.headersSent) res.status(404).json({ error: 'File not found' });
  });
}

async function remove(req, res) {
  if (!mongoose.isValidObjectId(req.params.fileId)) {
    return res.status(404).json({ error: 'File not found' });
  }
  const file = await File.findOne({ _id: req.params.fileId, projectId: req.project._id });
  if (!file) return res.status(404).json({ error: 'File not found' });

  if (req.user.role !== 'admin' && file.uploadedBy.toString() !== req.user.id) {
    return res.status(403).json({ error: 'Forbidden' });
  }


    await record({
    projectId: req.project._id,
    milestoneId: file.milestoneId,
    actor: req.user,
    action: 'file_deleted',
    note: `Deleted file: ${file.name}`,
  });
  
  await removeFromDisk(file.path);
  await file.deleteOne();
  res.status(204).end();
}

module.exports = { list, upload, download, remove };