const express = require('express');
const milestoneRoutes = require('./milestones');
const { requireAuth, requireRole } = require('../middleware/auth');
const { list, getOne, create, update, remove } = require('../controllers/projectController');
const commentRoutes = require('./comments');
const fileRoutes = require('./files');
const auditRoutes = require('./audit');
const router = express.Router();

router.use(requireAuth);
router.use('/:projectId/milestones', milestoneRoutes);
router.use('/:projectId/comments', commentRoutes);
router.use('/:projectId/files', fileRoutes);
router.use('/:projectId/audit', auditRoutes);
router.get('/', list);
router.get('/:id', getOne);
router.post('/', requireRole('admin'), create);
router.put('/:id', requireRole('admin'), update);
router.delete('/:id', requireRole('admin'), remove);

module.exports = router;