const express = require('express');
const { withProject } = require('../services/projectAccess');
const { list, create, remove } = require('../controllers/commentController');

const router = express.Router({ mergeParams: true });

router.use(withProject);
router.get('/', list);
router.post('/', create);
router.delete('/:id', remove);

module.exports = router;