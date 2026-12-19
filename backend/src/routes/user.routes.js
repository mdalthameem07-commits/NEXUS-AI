/**
 * Admin-only User Directory management routes (rendered inside Settings).
 * Supports Admin-only account creation (Employee, Technician, Admin), role changes,
 * account activation/deactivation, department reassignment, and password resets.
 */
import express from 'express';
import bcrypt from 'bcryptjs';
import { getDB } from '../config/db.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import {
  ROLES,
  USER_STATUSES,
  toObjectId,
  validateUserInput,
} from '../services/validation.service.js';
import { archiveUserToRecycleBin } from '../services/recycleBin.service.js';

const router = express.Router();

router.use(authenticate, requireRole('Admin'));

/**
 * GET /api/users
 * Lists all users with their managed Department name.
 */
router.get('/', async (req, res, next) => {
  try {
    const db = getDB();
    const { search } = req.query;
    const filter = {};

    if (search && String(search).trim()) {
      const regex = new RegExp(String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ name: regex }, { email: regex }, { role: regex }];
    }

    const [users, departments] = await Promise.all([
      db.collection('users')
        .find(filter, { projection: { passwordHash: 0 } })
        .sort({ createdAt: 1 })
        .toArray(),
      db.collection('departments').find({}).toArray(),
    ]);

    const deptMap = new Map(departments.map((d) => [d._id.toString(), d.name]));

    res.json({
      users: users.map((u) => ({
        _id: u._id.toString(),
        name: u.name,
        email: u.email,
        role: u.role,
        status: u.status,
        departmentId: u.departmentId ? u.departmentId.toString() : null,
        departmentName: u.departmentId ? (deptMap.get(u.departmentId.toString()) || 'IT Support') : 'IT Support',
        isSeeded: Boolean(u.isSeeded),
        createdAt: u.createdAt,
      })),
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/users
 * Admin-only: creates a new Employee, Technician, or Admin account with bcrypt hashing.
 */
router.post('/', async (req, res, next) => {
  try {
    const db = getDB();
    const { name, email, password, role = 'Employee', departmentId } = req.body || {};

    let resolvedDeptId = toObjectId(departmentId);
    if (!resolvedDeptId) {
      const defaultDept =
        (await db.collection('departments').findOne({ name: 'IT Support' })) ||
        (await db.collection('departments').findOne({}, { sort: { name: 1 } }));
      if (!defaultDept) {
        return res.status(400).json({ error: 'No departments configured. Create a department first.' });
      }
      resolvedDeptId = defaultDept._id;
    } else {
      const deptExists = await db.collection('departments').findOne({ _id: resolvedDeptId });
      if (!deptExists) {
        return res.status(404).json({ error: 'Selected department does not exist.' });
      }
    }

    const errors = validateUserInput({
      name,
      email,
      password,
      role,
      departmentId: resolvedDeptId,
    });
    if (errors.length > 0) {
      return res.status(400).json({ error: errors[0], errors });
    }

    const cleanPassword = String(password);
    if (cleanPassword.length < 8 || !/[a-zA-Z]/.test(cleanPassword) || !/[0-9!@#$%^&*(),.?":{}|<>_\-]/.test(cleanPassword)) {
      return res.status(400).json({
        error: 'Password must be at least 8 characters and include a letter plus a number or special character.',
      });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const duplicate = await db.collection('users').findOne({ email: normalizedEmail });
    if (duplicate) {
      return res.status(409).json({ error: 'An account with this email address already exists.' });
    }

    const passwordHash = await bcrypt.hash(cleanPassword, 10);
    const now = new Date();
    const doc = {
      name: String(name).trim(),
      email: normalizedEmail,
      passwordHash,
      role,
      departmentId: resolvedDeptId,
      status: 'Active',
      isSeeded: false,
      tokenVersion: 0,
      notifications: {
        emailOnReply: true,
        statusChanges: true,
        ticketAssigned: true,
        weeklyDigest: false,
      },
      createdAt: now,
      updatedAt: now,
    };

    const insertRes = await db.collection('users').insertOne(doc);
    const dept = await db.collection('departments').findOne({ _id: resolvedDeptId });

    res.status(201).json({
      user: {
        _id: insertRes.insertedId.toString(),
        name: doc.name,
        email: doc.email,
        role: doc.role,
        status: doc.status,
        departmentId: resolvedDeptId.toString(),
        departmentName: dept?.name || 'IT Support',
        isSeeded: false,
        createdAt: now,
      },
    });
  } catch (err) {
    if (err?.code === 11000) {
      return res.status(409).json({ error: 'An account with this email address already exists.' });
    }
    next(err);
  }
});

/**
 * PATCH /api/users/:id
 * Admin-only: updates user role, status (Active/Inactive), departmentId, or name.
 * Revokes prior JWT sessions via tokenVersion increment on role or status change.
 */
router.patch('/:id', async (req, res, next) => {
  try {
    const userId = toObjectId(req.params.id);
    if (!userId) {
      return res.status(400).json({ error: 'Invalid user ID.' });
    }

    const db = getDB();
    const existing = await db.collection('users').findOne({ _id: userId });
    if (!existing) {
      return res.status(404).json({ error: 'User not found.' });
    }

    const { status, role, departmentId, name } = req.body || {};
    const updates = {};

    if (role !== undefined) {
      if (!ROLES.includes(role)) {
        return res.status(400).json({ error: `Role must be one of: ${ROLES.join(', ')}.` });
      }
      if (existing._id.equals(req.user._id) && role !== 'Admin') {
        return res.status(400).json({ error: 'You cannot demote your own active Admin account.' });
      }
      updates.role = role;
    }

    if (status !== undefined) {
      if (!USER_STATUSES.includes(status)) {
        return res.status(400).json({ error: `Status must be Active or Inactive.` });
      }
      if (existing._id.equals(req.user._id) && status === 'Inactive') {
        return res.status(400).json({ error: 'You cannot deactivate your own active Admin session.' });
      }
      updates.status = status;
    }

    if (departmentId !== undefined) {
      const deptObjId = toObjectId(departmentId);
      if (!deptObjId) {
        return res.status(400).json({ error: 'Invalid departmentId.' });
      }
      const dept = await db.collection('departments').findOne({ _id: deptObjId });
      if (!dept) {
        return res.status(404).json({ error: 'Selected department does not exist.' });
      }
      updates.departmentId = deptObjId;
    }

    if (name !== undefined) {
      const trimmed = String(name).trim();
      if (trimmed.length < 2) {
        return res.status(400).json({ error: 'Name must be at least 2 characters.' });
      }
      updates.name = trimmed;
    }

    if (Object.keys(updates).length > 0) {
      updates.updatedAt = new Date();
      const updateOp = { $set: updates };
      const roleChanged = updates.role && updates.role !== existing.role;
      const statusChanged = updates.status && updates.status !== existing.status;
      if (roleChanged || statusChanged) {
        updateOp.$inc = { tokenVersion: 1 };
      }
      await db.collection('users').updateOne({ _id: userId }, updateOp);
    }

    const updated = await db
      .collection('users')
      .findOne({ _id: userId }, { projection: { passwordHash: 0 } });
    const dept = updated.departmentId
      ? await db.collection('departments').findOne({ _id: updated.departmentId })
      : null;

    res.json({
      user: {
        _id: updated._id.toString(),
        name: updated.name,
        email: updated.email,
        role: updated.role,
        status: updated.status,
        departmentId: updated.departmentId ? updated.departmentId.toString() : null,
        departmentName: dept?.name || 'IT Support',
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/users/:id/reset-password
 * Admin-only: sets a new password for the target user, hashes with bcrypt,
 * and increments tokenVersion to immediately log out existing sessions.
 */
router.post('/:id/reset-password', async (req, res, next) => {
  try {
    const userId = toObjectId(req.params.id);
    if (!userId) {
      return res.status(400).json({ error: 'Invalid user ID.' });
    }

    const cleanPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    if (
      cleanPassword.length < 8 ||
      !/[a-zA-Z]/.test(cleanPassword) ||
      !/[0-9!@#$%^&*(),.?":{}|<>_\-]/.test(cleanPassword)
    ) {
      return res.status(400).json({
        error: 'New password must be at least 8 characters and include a letter plus a number or special character.',
      });
    }

    const db = getDB();
    const existing = await db.collection('users').findOne({ _id: userId });
    if (!existing) {
      return res.status(404).json({ error: 'User not found.' });
    }

    const passwordHash = await bcrypt.hash(cleanPassword, 10);
    await db.collection('users').updateOne(
      { _id: userId },
      {
        $set: { passwordHash, updatedAt: new Date() },
        $inc: { tokenVersion: 1 },
      }
    );

    res.json({
      reset: true,
      userId: existing._id.toString(),
      email: existing.email,
      name: existing.name,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/users/:id
 * Admin-only: permanently removes a user account, unassigns any tickets assigned to
 * them, and deletes their personal notifications and AI chat threads.
 */
router.delete('/:id', async (req, res, next) => {
  try {
    const userId = toObjectId(req.params.id);
    if (!userId) {
      return res.status(400).json({ error: 'Invalid user ID.' });
    }

    const db = getDB();
    const existing = await db.collection('users').findOne({ _id: userId });
    if (!existing) {
      return res.status(404).json({ error: 'User not found.' });
    }

    if (existing._id.equals(req.user._id)) {
      return res.status(400).json({ error: 'You cannot delete your own active Admin account.' });
    }

    const archived = await archiveUserToRecycleBin(db, existing, req.user);

    res.json({
      deleted: true,
      recycled: true,
      recycleId: archived.recycleId,
      expiresAt: archived.expiresAt,
      userId: existing._id.toString(),
      email: existing.email,
      name: existing.name,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
