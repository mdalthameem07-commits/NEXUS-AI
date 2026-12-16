/**
 * Role-scoped Settings routes.
 * - Employees and Technicians receive only Profile and Notifications panels.
 * - Admins receive Profile, Notifications, Users, Departments, Security, and Integrations.
 */
import express from 'express';
import bcrypt from 'bcryptjs';
import { getDB } from '../config/db.js';
import { authenticate, requireRole, signToken } from '../middleware/auth.js';
import { getPowerBIStatus } from '../services/powerbi.service.js';
import {
  emptyRecycleBin,
  listRecycleBinItems,
  permanentlyDeleteRecycleItem,
  purgeExpiredRecycleItems,
  RECYCLE_RETENTION_DAYS,
  restoreRecycleBinItem,
} from '../services/recycleBin.service.js';
import { toObjectId } from '../services/validation.service.js';

const router = express.Router();

/**
 * GET /api/settings
 * Returns only the settings panels permitted for the authenticated user's role.
 */
router.get('/', authenticate, async (req, res, next) => {
  try {
    const db = getDB();
    const dept = req.user.departmentId
      ? await db.collection('departments').findOne({ _id: req.user.departmentId })
      : null;

    const profile = {
      _id: req.user._id.toString(),
      name: req.user.name,
      email: req.user.email,
      role: req.user.role,
      departmentId: req.user.departmentId ? req.user.departmentId.toString() : null,
      departmentName: dept?.name || 'IT Support',
    };

    const notifications = req.user.notifications || {
      emailOnReply: true,
      statusChanges: true,
      ticketAssigned: true,
      weeklyDigest: false,
    };

    if (req.user.role !== 'Admin') {
      return res.json({
        allowedPanels: ['profile', 'notifications'],
        profile,
        notifications,
      });
    }

    // Admin-only settings data
    await purgeExpiredRecycleItems(db);
    const [systemSettings, powerBiStatus, recycleBinCount] = await Promise.all([
      db.collection('settings').findOne({ _id: 'system_config' }),
      getPowerBIStatus(),
      db.collection('recycle_bin').countDocuments({}),
    ]);

    res.json({
      allowedPanels: ['profile', 'notifications', 'users', 'departments', 'recycle-bin', 'security', 'integrations'],
      profile,
      notifications,
      recycleBinCount,
      security: systemSettings?.security || {
        minPasswordLength: 8,
        sessionTimeoutHours: 24,
        enforceStrictRbac: true,
        allowSelfRegistration: true,
      },
      integrations: {
        powerBi: powerBiStatus,
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * PATCH /api/settings/profile
 * Allows any authenticated user to update their own Full Name and Email
 * (and Admin may also change their own department).
 */
router.patch('/profile', authenticate, async (req, res, next) => {
  try {
    const db = getDB();
    const { name, email, departmentId } = req.body || {};

    const cleanName = typeof name === 'string' ? name.trim() : '';
    const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';

    if (cleanName.length < 2) {
      return res.status(400).json({ error: 'Full name must be at least 2 characters.' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({ error: 'A valid email address is required.' });
    }

    const duplicate = await db.collection('users').findOne({
      _id: { $ne: req.user._id },
      email: cleanEmail,
    });
    if (duplicate) {
      return res.status(409).json({ error: 'That email address is already in use by another account.' });
    }

    const updates = {
      name: cleanName,
      email: cleanEmail,
      updatedAt: new Date(),
    };

    if (departmentId !== undefined && req.user.role === 'Admin') {
      const deptObjId = toObjectId(departmentId);
      if (!deptObjId) {
        return res.status(400).json({ error: 'Invalid departmentId.' });
      }
      const deptExists = await db.collection('departments').findOne({ _id: deptObjId });
      if (!deptExists) {
        return res.status(404).json({ error: 'Department not found.' });
      }
      updates.departmentId = deptObjId;
    }

    await db.collection('users').updateOne({ _id: req.user._id }, { $set: updates });

    const updated = await db
      .collection('users')
      .findOne({ _id: req.user._id }, { projection: { passwordHash: 0 } });
    const dept = updated.departmentId
      ? await db.collection('departments').findOne({ _id: updated.departmentId })
      : null;

    res.json({
      profile: {
        _id: updated._id.toString(),
        name: updated.name,
        email: updated.email,
        role: updated.role,
        departmentId: updated.departmentId ? updated.departmentId.toString() : null,
        departmentName: dept?.name || 'IT Support',
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * PATCH /api/settings/notifications
 * Updates the current user's notification toggles.
 */
router.patch('/notifications', authenticate, async (req, res, next) => {
  try {
    const db = getDB();
    const { emailOnReply, statusChanges, ticketAssigned, weeklyDigest } = req.body || {};
    const notifications = {
      emailOnReply: Boolean(emailOnReply),
      statusChanges: Boolean(statusChanges),
      ticketAssigned: Boolean(ticketAssigned),
      weeklyDigest: Boolean(weeklyDigest),
    };

    await db.collection('users').updateOne(
      { _id: req.user._id },
      { $set: { notifications, updatedAt: new Date() } }
    );

    res.json({ notifications });
  } catch (err) {
    next(err);
  }
});

/**
 * PATCH /api/settings/password
 * Authenticated (all roles for own account): verifies current password via bcrypt,
 * updates passwordHash, increments tokenVersion to revoke old sessions, and issues
 * a refreshed JWT token for the current session.
 */
router.patch('/password', authenticate, async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: 'Current password and new password are required.' });
    }

    const cleanNew = String(newPassword);
    if (cleanNew.length < 8) {
      return res.status(400).json({ error: 'New password must be at least 8 characters.' });
    }
    if (!/[a-zA-Z]/.test(cleanNew) || !/[0-9!@#$%^&*(),.?":{}|<>_\-]/.test(cleanNew)) {
      return res.status(400).json({
        error: 'New password must include at least one letter and one number or special character.',
      });
    }

    const db = getDB();
    const userDoc = await db.collection('users').findOne({ _id: req.user._id });
    if (!userDoc) {
      return res.status(404).json({ error: 'User account not found.' });
    }

    const matches = await bcrypt.compare(String(currentPassword), userDoc.passwordHash);
    if (!matches) {
      return res.status(401).json({ error: 'Current password is incorrect.' });
    }

    const passwordHash = await bcrypt.hash(cleanNew, 10);
    const nextTokenVersion = (typeof userDoc.tokenVersion === 'number' ? userDoc.tokenVersion : 0) + 1;
    const now = new Date();

    await db.collection('users').updateOne(
      { _id: req.user._id },
      { $set: { passwordHash, tokenVersion: nextTokenVersion, updatedAt: now } }
    );

    const freshToken = signToken({ ...userDoc, tokenVersion: nextTokenVersion });
    res.json({ updated: true, token: freshToken });
  } catch (err) {
    next(err);
  }
});

/**
 * PATCH /api/settings/security
 * Admin-only: updates global security policy settings.
 */
router.patch('/security', authenticate, requireRole('Admin'), async (req, res, next) => {
  try {
    const db = getDB();
    const {
      minPasswordLength = 8,
      sessionTimeoutHours = 24,
      enforceStrictRbac = true,
      allowSelfRegistration = true,
    } = req.body || {};

    const security = {
      minPasswordLength: Math.min(32, Math.max(6, Number(minPasswordLength) || 8)),
      sessionTimeoutHours: Math.min(720, Math.max(1, Number(sessionTimeoutHours) || 24)),
      enforceStrictRbac: Boolean(enforceStrictRbac),
      allowSelfRegistration: Boolean(allowSelfRegistration),
    };

    await db.collection('settings').updateOne(
      { _id: 'system_config' },
      { $set: { security, updatedAt: new Date() } },
      { upsert: true }
    );

    res.json({ security });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/settings/recycle-bin
 * Admin-only: lists soft-deleted Tickets and Knowledge Base articles recoverable within 30 days.
 */
router.get('/recycle-bin', authenticate, requireRole('Admin'), async (req, res, next) => {
  try {
    const db = getDB();
    const { type = 'All', search = '' } = req.query;
    const data = await listRecycleBinItems(db, { type, search });
    res.json({ ...data, retentionDays: RECYCLE_RETENTION_DAYS });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/settings/recycle-bin/:id/restore
 * Admin-only: restores a deleted Ticket (or KB article) back to its original collection & state.
 */
router.post('/recycle-bin/:id/restore', authenticate, requireRole('Admin'), async (req, res, next) => {
  try {
    const db = getDB();
    const result = await restoreRecycleBinItem(db, req.params.id, req.user);
    if (result.error) {
      return res.status(result.status || 400).json({ error: result.error });
    }
    res.json(result);
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/settings/recycle-bin/:id
 * Admin-only: permanently purges one item from the Recycle Bin and removes disk attachments.
 */
router.delete('/recycle-bin/:id', authenticate, requireRole('Admin'), async (req, res, next) => {
  try {
    const db = getDB();
    const result = await permanentlyDeleteRecycleItem(db, req.params.id);
    if (result.error) {
      return res.status(result.status || 400).json({ error: result.error });
    }
    res.json(result);
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/settings/recycle-bin
 * Admin-only: empties the Recycle Bin (or all items of a given ?type=ticket|kb).
 */
router.delete('/recycle-bin', authenticate, requireRole('Admin'), async (req, res, next) => {
  try {
    const db = getDB();
    const result = await emptyRecycleBin(db, req.query.type || 'All');
    res.json({ emptied: true, ...result });
  } catch (err) {
    next(err);
  }
});

export default router;
