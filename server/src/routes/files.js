const express = require('express');
const multer = require('multer');
const { withProject } = require('../services/projectAccess');
const { upload: uploader, MAX_FILE_SIZE } = require('../services/uploadConfig');
const { list, upload, download, remove } = require('../controllers/fileController');

const router = express.Router({ mergeParams: true });

// Turns upload problems into clear messages instead of a server crash
function handleUpload(req, res, next) {
  uploader.single('file')(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({ error: `File is too large (max ${MAX_FILE_SIZE / 1024 / 1024} MB)` });
      }
      return res.status(400).json({ error: 'Upload failed' });
    }
    if (err.code === 'INVALID_FILE_TYPE') {
      return res.status(415).json({ error: 'File type not allowed' });
    }
    next(err);
  });
}

router.use(withProject); // runs BEFORE the upload is saved
router.get('/', list);
router.post('/', handleUpload, upload);
router.get('/:fileId/download', download);
router.delete('/:fileId', remove);

module.exports = router;