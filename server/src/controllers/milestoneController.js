const mongoose = require('mongoose');
const { z } = require('zod');
const Milestone = require('../models/Milestone');
const Project = require('../models/Project');
const { scopeFor } = require('../services/scope');
const { progressFor, EMPTY_PROGRESS } = require('../services/progress');

const STATUSES = ['planned', 'in_progress', 'awaiting_approval', 'approved', 'changes_requested'];

const createSchema = z.object({
  title: z.string().min(1),
  dueDate: z.coerce.date(),
  status: z.enum(STATUSES).optional(),
});
const updateSchema = createSchema.partial();
const reorderSchema = z.object({ ids: z.array(z.string()).min(1) });

// Milestones have no clientId, so access is checked through the project.
// Returns the project, or sends a 404 and returns null.
async function loadProject(req, res) {
  const { projectId } = req.params;
  if (!mongoose.isValidObjectId(projectId)) {
    res.status(404).json({ error: 'Project not found' });
    return null;
  }
  const project = await Project.findOne({ _id: projectId, ...scopeFor(req.user) });
  if (!project) {
    res.status(404).json({ error: 'Project not found' });
    return null;
  }
  return project;
}

async function progressOf(project) {
  const map = await progressFor([project._id]);
  return map.get(project._id.toString()) || EMPTY_PROGRESS;
}

async function list(req, res) {
  const project = await loadProject(req, res);
  if (!project) return;
  const milestones = await Milestone.find({ projectId: project._id }).sort({ order: 1, createdAt: 1 });
  res.json({ milestones, progress: await progressOf(project) });
}

async function create(req, res) {
  const project = await loadProject(req, res);
  if (!project) return;
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid input' });
  const order = await Milestone.countDocuments({ projectId: project._id });
  const milestone = await Milestone.create({ ...parsed.data, projectId: project._id, order });
  res.status(201).json({ milestone, progress: await progressOf(project) });
}

async function update(req, res) {
  const project = await loadProject(req, res);
  if (!project) return;
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(404).json({ error: 'Milestone not found' });
  }
  const parsed = updateSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid input' });
  const milestone = await Milestone.findOneAndUpdate(
    { _id: req.params.id, projectId: project._id },
    parsed.data,
    { returnDocument: 'after', runValidators: true }
  );
  if (!milestone) return res.status(404).json({ error: 'Milestone not found' });
  res.json({ milestone, progress: await progressOf(project) });
}

async function remove(req, res) {
  const project = await loadProject(req, res);
  if (!project) return;
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(404).json({ error: 'Milestone not found' });
  }
  const milestone = await Milestone.findOneAndDelete({ _id: req.params.id, projectId: project._id });
  if (!milestone) return res.status(404).json({ error: 'Milestone not found' });
  res.status(204).end();
}

// Body: { ids: [milestoneId, ...] } in the new order. Must list every milestone once.
async function reorder(req, res) {
  const project = await loadProject(req, res);
  if (!project) return;
  const parsed = reorderSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid input' });

  const existing = await Milestone.find({ projectId: project._id }).select('_id');
  const existingIds = existing.map((m) => m._id.toString());
  const ids = parsed.data.ids;
  const valid =
    ids.length === existingIds.length &&
    new Set(ids).size === ids.length &&
    ids.every((id) => existingIds.includes(id));
  if (!valid) {
    return res.status(400).json({ error: 'ids must list every milestone of this project exactly once' });
  }

  await Milestone.bulkWrite(
    ids.map((id, index) => ({
      updateOne: { filter: { _id: id, projectId: project._id }, update: { order: index } },
    }))
  );
  const milestones = await Milestone.find({ projectId: project._id }).sort({ order: 1 });
  res.json({ milestones });
}

module.exports = { list, create, update, remove, reorder };