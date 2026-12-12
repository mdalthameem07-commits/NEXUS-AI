/**
 * Centralized Express error handler.
 * Translates Multer upload errors, validation errors, and unexpected exceptions
 * into consistent JSON error payloads.
 */
import multer from 'multer';

export function errorHandler(err, _req, res, _next) {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({
        error: 'Attachment exceeds the 5 MB per-file size limit.',
      });
    }
    if (err.code === 'LIMIT_FILE_COUNT') {
      return res.status(400).json({
        error: 'Maximum 5 attachments can be uploaded per ticket.',
      });
    }
    return res.status(400).json({ error: `Upload error: ${err.message}` });
  }

  if (err?.code === 'INVALID_FILE_TYPE') {
    return res.status(400).json({ error: err.message });
  }

  if (err?.message?.startsWith('CORS blocked')) {
    return res.status(403).json({ error: err.message });
  }

  const status = err.status || 500;
  const message = status >= 500 && process.env.NODE_ENV === 'production'
    ? 'Internal server error'
    : err.message || 'Internal server error';

  if (status >= 500) {
    console.error('[ServerError]', err);
  }

  res.status(status).json({ error: message });
}
