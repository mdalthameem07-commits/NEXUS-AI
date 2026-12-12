/**
 * Multer file upload middleware for ticket attachments.
 * Strictly enforces image (PNG, JPG, GIF, WEBP) and PDF files up to 5 MB each.
 */
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import multer from 'multer';
import env from '../config/env.js';
import {
  ALLOWED_ATTACHMENT_MIME_TYPES,
  MAX_ATTACHMENT_SIZE_BYTES,
} from '../services/validation.service.js';

const ALLOWED_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.pdf']);

/**
 * Ensures the configured upload directory exists on disk.
 */
export function ensureUploadDir() {
  if (!fs.existsSync(env.uploadDir)) {
    fs.mkdirSync(env.uploadDir, { recursive: true });
  }
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    ensureUploadDir();
    cb(null, env.uploadDir);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeExt = ALLOWED_EXTENSIONS.has(ext) ? ext : '';
    const uniqueName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${safeExt}`;
    cb(null, uniqueName);
  },
});

function fileFilter(_req, file, cb) {
  const ext = path.extname(file.originalname).toLowerCase();
  const mimeValid = ALLOWED_ATTACHMENT_MIME_TYPES.has(file.mimetype);
  const extValid = ALLOWED_EXTENSIONS.has(ext);

  if (!mimeValid || !extValid) {
    const err = new Error(
      `Unsupported file "${file.originalname}". Only images (PNG, JPG, GIF, WEBP) and PDFs are allowed.`
    );
    err.status = 400;
    err.code = 'INVALID_FILE_TYPE';
    return cb(err);
  }

  cb(null, true);
}

export const ticketAttachmentUpload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: MAX_ATTACHMENT_SIZE_BYTES,
    files: 5,
  },
});
