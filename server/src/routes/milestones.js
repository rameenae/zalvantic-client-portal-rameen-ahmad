const express = require('express');
const { requireRole } = require('../middleware/auth');
const { list, create, update, remove, reorder } = require('../controllers/milestoneController');

// mergeParams lets this router read :projectId from the parent route
const router = express.Router({ mergeParams: true });

router.get('/', list);
router.post('/', requireRole('admin'), create);
router.put('/reorder', requireRole('admin'), reorder);
router.put('/:id', requireRole('admin'), update);
router.delete('/:id', requireRole('admin'), remove);

module.exports = router;