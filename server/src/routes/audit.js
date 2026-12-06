const express = require('express');
const { withProject } = require('../services/projectAccess');
const AuditEntry = require('../models/AuditEntry');

const router = express.Router({ mergeParams: true });

router.use(withProject);
router.get('/', async (req, res) => {
  const entries = await AuditEntry.find({ projectId: req.project._id })
    .populate('actor', 'email role')
    .sort({ createdAt: -1 })
    .limit(200);
  res.json({ entries });
});

module.exports = router;