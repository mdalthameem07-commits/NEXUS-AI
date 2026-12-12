/**
 * Department management routes (lives inside Admin Settings).
 * Supports Admin-only CRUD, listing attached users/tickets, bulk reassignment
 * of selected users and tickets to another department in a single action, and
 * strict server-side deletion blocking when any users or tickets remain attached.
 */
import express from 'express';
import { getDB } from '../config/db.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { triggerImmediatePush } from '../services/powerbi.service.js';
import { toObjectId, validateDepartmentInput } from '../services/validation.service.js';

const router = express.Router();

/**
 * GET /api/departments
 * Lists managed departments. Admins also receive attached userCount and ticketCount.
 */
router.get('/', authenticate, async (req, res, next) => {
  try {
    const db = getDB();
    const departments = await db.collection('departments').find({}).sort({ name: 1 }).toArray();

    if (req.user.role !== 'Admin') {
      return res.json({
        departments: departments.map((d) => ({
          _id: d._id.toString(),
          name: d.name,
          description: d.description || '',
        })),
      });
    }

    const [userCounts, ticketCounts] = await Promise.all([
      db.collection('users')
        .aggregate([{ $group: { _id: '$departmentId', count: { $sum: 1 } } }])
        .toArray(),
      db.collection('tickets')
        .aggregate([{ $group: { _id: '$departmentId', count: { $sum: 1 } } }])
        .toArray(),
    ]);

    const userCountMap = new Map(userCounts.map((u) => [u._id?.toString(), u.count]));
    const ticketCountMap = new Map(ticketCounts.map((t) => [t._id?.toString(), t.count]));

    res.json({
      departments: departments.map((d) => {
        const idStr = d._id.toString();
        return {
          _id: idStr,
          name: d.name,
          description: d.description || '',
          userCount: userCountMap.get(idStr) || 0,
          ticketCount: ticketCountMap.get(idStr) || 0,
          createdAt: d.createdAt,
          updatedAt: d.updatedAt,
        };
      }),
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/departments
 * Admin-only: creates a new department.
 */
router.post('/', authenticate, requireRole('Admin'), async (req, res, next) => {
  try {
    const { name, description = '' } = req.body || {};
    const errors = validateDepartmentInput({ name, description });
    if (errors.length > 0) {
      return res.status(400).json({ error: errors[0], errors });
    }

    const db = getDB();
    const cleanName = String(name).trim();
    const existing = await db.collection('departments').findOne({
      name: { $regex: new RegExp(`^${cleanName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
    });
    if (existing) {
      return res.status(409).json({ error: `Department "${cleanName}" already exists.` });
    }

    const now = new Date();
    const doc = {
      name: cleanName,
      description: String(description).trim(),
      createdAt: now,
      updatedAt: now,
    };

    const result = await db.collection('departments').insertOne(doc);
    res.status(201).json({
      department: {
        _id: result.insertedId.toString(),
        ...doc,
        userCount: 0,
        ticketCount: 0,
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * PATCH /api/departments/:id
 * Admin-only: edits department name and/or description.
 */
router.patch('/:id', authenticate, requireRole('Admin'), async (req, res, next) => {
  try {
    const deptId = toObjectId(req.params.id);
    if (!deptId) {
      return res.status(400).json({ error: 'Invalid department ID.' });
    }

    const db = getDB();
    const existing = await db.collection('departments').findOne({ _id: deptId });
    if (!existing) {
      return res.status(404).json({ error: 'Department not found.' });
    }

    const { name, description } = req.body || {};
    const merged = {
      name: name !== undefined ? String(name).trim() : existing.name,
      description: description !== undefined ? String(description).trim() : existing.description || '',
    };

    const errors = validateDepartmentInput(merged);
    if (errors.length > 0) {
      return res.status(400).json({ error: errors[0], errors });
    }

    const duplicate = await db.collection('departments').findOne({
      _id: { $ne: deptId },
      name: { $regex: new RegExp(`^${merged.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
    });
    if (duplicate) {
      return res.status(409).json({ error: `Department "${merged.name}" already exists.` });
    }

    const updatedAt = new Date();
    await db.collection('departments').updateOne(
      { _id: deptId },
      { $set: { ...merged, updatedAt } }
    );

    triggerImmediatePush('department-update');

    res.json({
      department: {
        _id: deptId.toString(),
        ...merged,
        updatedAt,
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/departments/:id/references
 * Admin-only: returns attached users and tickets in this department so Admin can
 * select and bulk-reassign them to another department before deletion.
 */
router.get('/:id/references', authenticate, requireRole('Admin'), async (req, res, next) => {
  try {
    const deptId = toObjectId(req.params.id);
    if (!deptId) {
      return res.status(400).json({ error: 'Invalid department ID.' });
    }

    const db = getDB();
    const dept = await db.collection('departments').findOne({ _id: deptId });
    if (!dept) {
      return res.status(404).json({ error: 'Department not found.' });
    }

    const [users, tickets, ticketTotal] = await Promise.all([
      db.collection('users')
        .find({ departmentId: deptId }, { projection: { name: 1, email: 1, role: 1 } })
        .sort({ name: 1 })
        .toArray(),
      db.collection('tickets')
        .find(
          { departmentId: deptId },
          { projection: { ticketNumber: 1, title: 1, status: 1, priority: 1 } }
        )
        .sort({ createdAt: -1 })
        .limit(200)
        .toArray(),
      db.collection('tickets').countDocuments({ departmentId: deptId }),
    ]);

    res.json({
      department: { _id: dept._id.toString(), name: dept.name },
      users: users.map((u) => ({
        _id: u._id.toString(),
        name: u.name,
        email: u.email,
        role: u.role,
      })),
      tickets: tickets.map((t) => ({
        _id: t._id.toString(),
        ticketNumber: t.ticketNumber,
        title: t.title,
        status: t.status,
        priority: t.priority,
      })),
      totalTicketCount: ticketTotal,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/departments/:id/reassign
 * Admin-only: bulk reassigns selected users and/or tickets (or all records) from
 * source department :id to targetDepartmentId in one action.
 */
router.post('/:id/reassign', authenticate, requireRole('Admin'), async (req, res, next) => {
  try {
    const sourceDeptId = toObjectId(req.params.id);
    const {
      targetDepartmentId,
      userIds = [],
      ticketIds = [],
      reassignAllUsers = false,
      reassignAllTickets = false,
    } = req.body || {};

    const targetDeptId = toObjectId(targetDepartmentId);
    if (!sourceDeptId || !targetDeptId) {
      return res.status(400).json({ error: 'Valid source and target department IDs are required.' });
    }
    if (sourceDeptId.equals(targetDeptId)) {
      return res.status(400).json({ error: 'Target department must be different from the source department.' });
    }

    const db = getDB();
    const [sourceDept, targetDept] = await Promise.all([
      db.collection('departments').findOne({ _id: sourceDeptId }),
      db.collection('departments').findOne({ _id: targetDeptId }),
    ]);

    if (!sourceDept || !targetDept) {
      return res.status(404).json({ error: 'Source or target department not found.' });
    }

    const now = new Date();
    let usersReassigned = 0;
    let ticketsReassigned = 0;

    if (reassignAllUsers) {
      const resUsers = await db.collection('users').updateMany(
        { departmentId: sourceDeptId },
        { $set: { departmentId: targetDeptId, updatedAt: now } }
      );
      usersReassigned = resUsers.modifiedCount;
    } else if (Array.isArray(userIds) && userIds.length > 0) {
      const validUserIds = userIds.map(toObjectId).filter(Boolean);
      if (validUserIds.length > 0) {
        const resUsers = await db.collection('users').updateMany(
          { _id: { $in: validUserIds }, departmentId: sourceDeptId },
          { $set: { departmentId: targetDeptId, updatedAt: now } }
        );
        usersReassigned = resUsers.modifiedCount;
      }
    }

    if (reassignAllTickets) {
      const resTickets = await db.collection('tickets').updateMany(
        { departmentId: sourceDeptId },
        { $set: { departmentId: targetDeptId, updatedAt: now } }
      );
      ticketsReassigned = resTickets.modifiedCount;
    } else if (Array.isArray(ticketIds) && ticketIds.length > 0) {
      const validTicketIds = ticketIds.map(toObjectId).filter(Boolean);
      if (validTicketIds.length > 0) {
        const resTickets = await db.collection('tickets').updateMany(
          { _id: { $in: validTicketIds }, departmentId: sourceDeptId },
          { $set: { departmentId: targetDeptId, updatedAt: now } }
        );
        ticketsReassigned = resTickets.modifiedCount;
      }
    }

    if (usersReassigned === 0 && ticketsReassigned === 0) {
      return res.status(400).json({
        error: 'Select at least one user or ticket (or choose Reassign All) to move.',
      });
    }

    if (ticketsReassigned > 0) {
      triggerImmediatePush('department-reassign');
    }

    res.json({
      reassigned: true,
      sourceDepartment: sourceDept.name,
      targetDepartment: targetDept.name,
      usersReassigned,
      ticketsReassigned,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/departments/:id
 * Admin-only: strictly blocks deletion if any users or tickets remain attached.
 */
router.delete('/:id', authenticate, requireRole('Admin'), async (req, res, next) => {
  try {
    const deptId = toObjectId(req.params.id);
    if (!deptId) {
      return res.status(400).json({ error: 'Invalid department ID.' });
    }

    const db = getDB();
    const dept = await db.collection('departments').findOne({ _id: deptId });
    if (!dept) {
      return res.status(404).json({ error: 'Department not found.' });
    }

    const [attachedUsers, attachedTickets] = await Promise.all([
      db.collection('users').countDocuments({ departmentId: deptId }),
      db.collection('tickets').countDocuments({ departmentId: deptId }),
    ]);

    if (attachedUsers > 0 || attachedTickets > 0) {
      return res.status(409).json({
        error: `Cannot delete "${dept.name}": ${attachedUsers} user(s) and ${attachedTickets} ticket(s) are still assigned to this department. Bulk-reassign them first.`,
        attachedUsers,
        attachedTickets,
      });
    }

    await db.collection('departments').deleteOne({ _id: deptId });
    res.json({ deleted: true, name: dept.name });
  } catch (err) {
    next(err);
  }
});

export default router;
