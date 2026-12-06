const mongoose = require('mongoose');
const Project = require('../models/Project');
const { scopeFor } = require('./scope');

// Loads the project through scopeFor(). Sends 404 if the user may not see it.
async function withProject(req, res, next) {
  try {
    const { projectId } = req.params;
    if (!mongoose.isValidObjectId(projectId)) {
      return res.status(404).json({ error: 'Project not found' });
    }
    const project = await Project.findOne({ _id: projectId, ...scopeFor(req.user) });
    if (!project) return res.status(404).json({ error: 'Project not found' });
    req.project = project;
    next();
  } catch (err) {
    next(err);
  }
}

module.exports = { withProject };