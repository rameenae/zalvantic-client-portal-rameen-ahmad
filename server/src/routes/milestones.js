const express = require('express');
const { requireRole } = require('../middleware/auth');
const { list, create, update, remove, reorder, transition } = require('../controllers/milestoneController');

// mergeParams lets this router read :projectId from the parent route
const router = express.Router({ mergeParams: true });

router.get('/', list);
router.post('/', requireRole('admin'), create);
router.put('/reorder', requireRole('admin'), reorder);
router.put('/:id', requireRole('admin'), update);
router.delete('/:id', requireRole('admin'), remove);
// Both roles may try it. The state machine decides who may do what.
router.post('/:id/transition', transition);

module.exports = router;