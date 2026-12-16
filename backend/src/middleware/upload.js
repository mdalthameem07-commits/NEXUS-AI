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

/**
 * Inspects file magic bytes on disk to prevent MIME/extension spoofing
 * (e.g., executable/HTML renamed to .png or .pdf).
 */
export function hasValidMagicBytes(filePath, mimeType) {
  const fd = fs.openSync(filePath, 'r');
  try {
    const buf = Buffer.alloc(16);
    const bytesRead = fs.readSync(fd, buf, 0, 16, 0);
    if (bytesRead < 4) return false;

    if (mimeType === 'image/png') {
      return (
        bytesRead >= 8 &&
        buf[0] === 0x89 &&
        buf[1] === 0x50 &&
        buf[2] === 0x4e &&
        buf[3] === 0x47 &&
        buf[4] === 0x0d &&
        buf[5] === 0x0a &&
        buf[6] === 0x1a &&
        buf[7] === 0x0a
      );
    }

    if (mimeType === 'image/jpeg') {
      return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    }

    if (mimeType === 'image/gif') {
      const sig = buf.subarray(0, 6).toString('ascii');
      return sig === 'GIF87a' || sig === 'GIF89a';
    }

    if (mimeType === 'image/webp') {
      return (
        bytesRead >= 12 &&
        buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buf.subarray(8, 12).toString('ascii') === 'WEBP'
      );
    }

    if (mimeType === 'application/pdf') {
      return buf.subarray(0, 5).toString('ascii') === '%PDF-';
    }

    return false;
  } finally {
    fs.closeSync(fd);
  }
}

/**
 * Middleware executed after Multer upload: rejects & deletes any files whose
 * binary content does not match the declared image/PDF signature.
 */
export function validateUploadedSignatures(req, res, next) {
  const files = req.files || [];
  for (const file of files) {
    let valid = false;
    try {
      valid = hasValidMagicBytes(file.path, file.mimetype);
    } catch {
      valid = false;
    }
    if (!valid) {
      for (const f of files) {
        fs.unlink(f.path, () => {});
      }
      return res.status(400).json({
        error: `Invalid file signature for "${file.originalname}". Only authentic PNG, JPG, GIF, WEBP, or PDF files are permitted.`,
      });
    }
  }
  next();
}
