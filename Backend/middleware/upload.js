const multer = require('multer');
const HttpError = require('../utils/httpError');

const MAX_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
  'image/heic',
  'image/heif',
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_BYTES, files: 1 },
  fileFilter(req, file, cb) {
    if (!ALLOWED.has(file.mimetype)) {
      return cb(new HttpError(400, 'Only JPEG, PNG, WebP, AVIF or HEIC images are allowed'));
    }
    cb(null, true);
  },
});

module.exports = { upload, MAX_BYTES };
