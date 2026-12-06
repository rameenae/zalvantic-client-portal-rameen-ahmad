const mongoose = require('mongoose');
const { z } = require('zod');
const Comment = require('../models/Comment');
const Milestone = require('../models/Milestone');
const { record } = require('../services/audit');

const createSchema = z.object({
  text: z.string().trim().min(1).max(2000),
  milestoneId: z.string().optional(),
});

async function list(req, res) {
  const comments = await Comment.find({ projectId: req.project._id })
    .populate('author', 'email role')
    .sort({ createdAt: 1 });
  res.json({ comments });
}

async function create(req, res) {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid input' });

  const { text, milestoneId } = parsed.data;
  if (milestoneId) {
    const ok =
      mongoose.isValidObjectId(milestoneId) &&
      (await Milestone.exists({ _id: milestoneId, projectId: req.project._id }));
    if (!ok) return res.status(400).json({ error: 'Milestone not found in this project' });
  }

  const comment = await Comment.create({
    projectId: req.project._id,
    milestoneId: milestoneId || null,
    authorId: req.user.id,
    text,
  });
  await comment.populate('author', 'email role');
  res.status(201).json({ comment });
}

async function remove(req, res) {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(404).json({ error: 'Comment not found' });
  }
  const comment = await Comment.findOne({ _id: req.params.id, projectId: req.project._id });
  if (!comment) return res.status(404).json({ error: 'Comment not found' });

  // Admins can delete any comment. Clients only their own.
  if (req.user.role !== 'admin' && comment.authorId.toString() !== req.user.id) {
    return res.status(403).json({ error: 'Forbidden' });
  }

    await record({
    projectId: req.project._id,
    milestoneId: comment.milestoneId,
    actor: req.user,
    action: 'comment_deleted',
    note: `Deleted a comment: "${comment.text.slice(0, 80)}"`,
  });
  
  await comment.deleteOne();
  res.status(204).end();
}

module.exports = { list, create, remove };