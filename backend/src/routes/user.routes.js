/**
 * Admin-only User Directory management routes (rendered inside Settings).
 * Technicians cannot be created from the UI; Admin can inspect users, toggle
 * Active/Inactive status, or update user department/name.
 */
import express from 'express';
import { getDB } from '../config/db.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { toObjectId, USER_STATUSES } from '../services/validation.service.js';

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
 * PATCH /api/users/:id
 * Admin-only: updates user status (Active/Inactive), departmentId, or name.
 * Does not allow creating or promoting to Technician from the UI.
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

    const { status, departmentId, name } = req.body || {};
    const updates = {};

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
      if (updates.status && updates.status !== existing.status) {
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

export default router;
