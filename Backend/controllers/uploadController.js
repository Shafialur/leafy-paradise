const env = require('../config/env');
const { cloudinary, isConfigured } = require('../config/cloudinary');
const HttpError = require('../utils/httpError');

function uploadBuffer(buffer) {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: env.cloudinary.folder,
        resource_type: 'image',
        // Cap stored size; Cloudinary keeps the aspect ratio.
        transformation: [{ width: 2000, height: 2000, crop: 'limit' }],
      },
      (err, result) => (err ? reject(err) : resolve(result))
    );
    stream.end(buffer);
  });
}

/** POST /api/admin/upload  multipart/form-data, field name "image". Returns the secure Cloudinary URL. */
async function uploadImage(req, res) {
  if (!isConfigured) throw new HttpError(503, 'Image upload is not configured on the server');
  if (!req.file) throw new HttpError(400, 'Attach an image file in the "image" field');

  let result;
  try {
    result = await uploadBuffer(req.file.buffer);
  } catch (err) {
    console.error('Cloudinary upload failed:', err.message || err);
    throw new HttpError(502, 'Image upload failed, please try again');
  }

  res.status(201).json({
    url: result.secure_url,
    public_id: result.public_id,
    width: result.width,
    height: result.height,
    format: result.format,
    bytes: result.bytes,
  });
}

module.exports = { uploadImage };
