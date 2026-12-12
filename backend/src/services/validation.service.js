/**
 * Native MongoDB document validation and schema constants.
 * Replaces ORM/Mongoose schemas with explicit write-time validation helpers.
 */
import { ObjectId } from 'mongodb';

export const ROLES = ['Employee', 'Technician', 'Admin'];
export const TICKET_CATEGORIES = ['Hardware', 'Software', 'Network', 'Security'];
export const TICKET_PRIORITIES = ['High', 'Medium', 'Low'];
export const TICKET_STATUSES = ['Open', 'In Progress', 'On Hold', 'Resolved', 'Closed'];
export const USER_STATUSES = ['Active', 'Inactive'];

export const ALLOWED_ATTACHMENT_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/gif',
  'image/webp',
  'application/pdf',
]);

export const MAX_ATTACHMENT_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

/**
 * Parses a valid MongoDB ObjectId or returns null.
 */
export function toObjectId(value) {
  if (!value) return null;
  if (value instanceof ObjectId) return value;
  if (typeof value === 'string' && ObjectId.isValid(value)) {
    return new ObjectId(value);
  }
  return null;
}

/**
 * Validates user creation payload.
 */
export function validateUserInput({ name, email, password, role = 'Employee', departmentId }) {
  const errors = [];
  if (!name || typeof name !== 'string' || name.trim().length < 2) {
    errors.push('Full name must be at least 2 characters.');
  }
  if (!email || typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    errors.push('A valid email address is required.');
  }
  if (!password || typeof password !== 'string' || password.length < 6) {
    errors.push('Password must be at least 6 characters.');
  }
  if (!ROLES.includes(role)) {
    errors.push(`Role must be one of: ${ROLES.join(', ')}.`);
  }
  if (!toObjectId(departmentId)) {
    errors.push('A valid departmentId is required.');
  }
  return errors;
}

/**
 * Validates department creation/update payload.
 */
export function validateDepartmentInput({ name, description }) {
  const errors = [];
  if (!name || typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 60) {
    errors.push('Department name must be between 2 and 60 characters.');
  }
  if (description !== undefined && typeof description !== 'string') {
    errors.push('Department description must be a string.');
  }
  return errors;
}

/**
 * Validates ticket creation payload.
 */
export function validateTicketCreateInput({ title, category, priority, description }) {
  const errors = [];
  if (!title || typeof title !== 'string' || title.trim().length < 3 || title.trim().length > 160) {
    errors.push('Issue title must be between 3 and 160 characters.');
  }
  if (!TICKET_CATEGORIES.includes(category)) {
    errors.push(`Category must be exactly one of: ${TICKET_CATEGORIES.join(', ')}.`);
  }
  if (!TICKET_PRIORITIES.includes(priority)) {
    errors.push(`Priority must be one of: ${TICKET_PRIORITIES.join(', ')}.`);
  }
  if (!description || typeof description !== 'string' || description.trim().length < 5) {
    errors.push('Description must be at least 5 characters.');
  }
  return errors;
}

/**
 * Validates Knowledge Base article payload.
 */
export function validateKbArticleInput({ title, category, summary, body }) {
  const errors = [];
  if (!title || typeof title !== 'string' || title.trim().length < 3) {
    errors.push('Article title must be at least 3 characters.');
  }
  if (!TICKET_CATEGORIES.includes(category)) {
    errors.push(`Category must be one of: ${TICKET_CATEGORIES.join(', ')}.`);
  }
  if (!summary || typeof summary !== 'string' || summary.trim().length < 5) {
    errors.push('Article summary must be at least 5 characters.');
  }
  if (!body || typeof body !== 'string' || body.trim().length < 10) {
    errors.push('Article body must be at least 10 characters.');
  }
  return errors;
}

/**
 * Validates asset record payload for Run Diagnostics.
 */
export function validateAssetInput({ name, assetTag, host, checks }) {
  const errors = [];
  if (!name || typeof name !== 'string') errors.push('Asset name is required.');
  if (!assetTag || typeof assetTag !== 'string') errors.push('Asset tag is required.');
  if (!host || typeof host !== 'string') errors.push('Asset host is required.');
  if (!Array.isArray(checks) || checks.length === 0) {
    errors.push('Asset must define at least one diagnostic check.');
  }
  return errors;
}
