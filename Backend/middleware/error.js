const multer = require('multer');
const env = require('../config/env');
const HttpError = require('../utils/httpError');

function notFound(req, res) {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
}

// Maps MySQL / TiDB error codes to client-facing responses.
const DB_ERRORS = {
  ER_DUP_ENTRY: [409, 'A record with this value already exists'],
  ER_NO_REFERENCED_ROW: [400, 'A referenced record does not exist'],
  ER_NO_REFERENCED_ROW_2: [400, 'A referenced record does not exist'],
  ER_ROW_IS_REFERENCED: [409, 'This record is still in use and cannot be deleted'],
  ER_ROW_IS_REFERENCED_2: [409, 'This record is still in use and cannot be deleted'],
  ER_DATA_TOO_LONG: [400, 'One of the values is too long'],
  ER_TRUNCATED_WRONG_VALUE_FOR_FIELD: [400, 'One of the values has the wrong format'],
  ER_WARN_DATA_OUT_OF_RANGE: [400, 'One of the values is out of range'],
};

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  let status = 500;
  let message = 'Something went wrong on our side';
  let details;

  if (err instanceof HttpError) {
    status = err.status;
    message = err.message;
    details = err.details;
  } else if (err instanceof multer.MulterError) {
    status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    message = err.code === 'LIMIT_FILE_SIZE' ? 'Image is too large (max 5 MB)' : err.message;
  } else if (err.type === 'entity.parse.failed') {
    status = 400;
    message = 'Request body is not valid JSON';
  } else if (err.type === 'entity.too.large') {
    status = 413;
    message = 'Request body is too large';
  } else if (err.code && DB_ERRORS[err.code]) {
    [status, message] = DB_ERRORS[err.code];
  }

  if (status >= 500) {
    console.error(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl}`, err);
  }

  const body = { error: message };
  if (details !== undefined) body.details = details;
  if (status >= 500 && env.nodeEnv !== 'production') body.debug = err.message;
  res.status(status).json(body);
}

module.exports = { notFound, errorHandler };
