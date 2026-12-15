/**
 * Notification routes for the signed-in user's TopBar bell menu.
 * Supports live listing, unread count, single-item mark-read, mark-all-read, and clear.
 */
import express from 'express';
import { getDB } from '../config/db.js';
import { authenticate } from '../middleware/auth.js';
import { toObjectId } from '../services/validation.service.js';

const router = express.Router();

/**
 * GET /api/notifications
 * Returns recent notifications and unread count strictly for the authenticated user.
 */
router.get('/', authenticate, async (req, res, next) => {
  try {
    const db = getDB();
    const [items, unreadCount] = await Promise.all([
      db
        .collection('notifications')
        .find({ userId: req.user._id })
        .sort({ createdAt: -1 })
        .limit(25)
        .toArray(),
      db.collection('notifications').countDocuments({ userId: req.user._id, read: false }),
    ]);

    res.json({
      unreadCount,
      notifications: items.map((n) => ({
        _id: n._id.toString(),
        type: n.type,
        title: n.title,
        message: n.message,
        ticketNumber: n.ticketNumber || null,
        link: n.link || '/tickets',
        read: Boolean(n.read),
        createdAt: n.createdAt,
      })),
    });
  } catch (err) {
    next(err);
  }
});

/**
 * PATCH /api/notifications/read-all
 * Marks all unread notifications for the authenticated user as read.
 */
router.patch('/read-all', authenticate, async (req, res, next) => {
  try {
    const db = getDB();
    const resUpdate = await db
      .collection('notifications')
      .updateMany({ userId: req.user._id, read: false }, { $set: { read: true, readAt: new Date() } });

    res.json({ updated: resUpdate.modifiedCount || 0 });
  } catch (err) {
    next(err);
  }
});

/**
 * PATCH /api/notifications/:id/read
 * Marks a specific notification owned by the current user as read.
 */
router.patch('/:id/read', authenticate, async (req, res, next) => {
  try {
    const objId = toObjectId(req.params.id);
    if (!objId) {
      return res.status(400).json({ error: 'Invalid notification ID.' });
    }
    const db = getDB();
    await db
      .collection('notifications')
      .updateOne({ _id: objId, userId: req.user._id }, { $set: { read: true, readAt: new Date() } });

    res.json({ read: true });
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/notifications
 * Clears all notifications for the current user.
 */
router.delete('/', authenticate, async (req, res, next) => {
  try {
    const db = getDB();
    const resDel = await db.collection('notifications').deleteMany({ userId: req.user._id });
    res.json({ cleared: resDel.deletedCount || 0 });
  } catch (err) {
    next(err);
  }
});

export default router;
