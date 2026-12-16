/**
 * Ticket CRUD, messaging, activity timeline, and attachment download routes.
 * Enforces strict server-side role scoping:
 *  - Employees: only tickets they created
 *  - Technicians: only tickets assigned to them
 *  - Admins: all tickets, plus exclusive permission to assign/reassign, edit priority/category, or delete
 */
import express from 'express';
import fs from 'fs';
import path from 'path';
import { getDB } from '../config/db.js';
import env from '../config/env.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { ticketAttachmentUpload, validateUploadedSignatures } from '../middleware/upload.js';
import { createNotificationsForUsers } from '../services/notification.service.js';
import { triggerImmediatePush } from '../services/powerbi.service.js';
import { archiveTicketToRecycleBin } from '../services/recycleBin.service.js';
import {
  TICKET_CATEGORIES,
  TICKET_PRIORITIES,
  TICKET_STATUSES,
  toObjectId,
  validateTicketCreateInput,
} from '../services/validation.service.js';

const router = express.Router();

/**
 * Builds the mandatory MongoDB filter that restricts ticket visibility by role.
 */
function buildRoleScopeFilter(user, { mineOnly = false } = {}) {
  if (user.role === 'Admin') {
    if (mineOnly) {
      return { $or: [{ createdBy: user._id }, { assignedTo: user._id }] };
    }
    return {};
  }
  if (user.role === 'Technician') {
    // Technicians must NEVER see tickets not assigned to them
    return { assignedTo: user._id };
  }
  // Employees must NEVER see other users' tickets
  return { createdBy: user._id };
}

/**
 * Verifies whether the authenticated user can access a given ticket document.
 */
function canAccessTicket(user, ticket) {
  if (!ticket) return false;
  if (user.role === 'Admin') return true;
  if (user.role === 'Technician') {
    return Boolean(ticket.assignedTo && ticket.assignedTo.equals(user._id));
  }
  return Boolean(ticket.createdBy && ticket.createdBy.equals(user._id));
}

/**
 * Resolves a ticket by MongoDB ObjectId OR ticketNumber (e.g. "TK-1007").
 */
async function findTicketByParam(db, paramId) {
  const objId = toObjectId(paramId);
  if (objId) {
    return db.collection('tickets').findOne({ _id: objId });
  }
  return db.collection('tickets').findOne({ ticketNumber: String(paramId).toUpperCase() });
}

/**
 * Enriches an array of ticket documents with creator, department, and (Admin-only) assignee info.
 */
async function enrichTickets(db, tickets, userRole) {
  if (tickets.length === 0) return [];

  const userIds = new Set();
  const deptIds = new Set();
  for (const t of tickets) {
    if (t.createdBy) userIds.add(t.createdBy.toString());
    if (userRole === 'Admin' && t.assignedTo) userIds.add(t.assignedTo.toString());
    if (t.departmentId) deptIds.add(t.departmentId.toString());
  }

  const [users, departments] = await Promise.all([
    db.collection('users')
      .find(
        { _id: { $in: [...userIds].map((id) => toObjectId(id)).filter(Boolean) } },
        { projection: { name: 1, email: 1, role: 1 } }
      )
      .toArray(),
    db.collection('departments')
      .find({ _id: { $in: [...deptIds].map((id) => toObjectId(id)).filter(Boolean) } })
      .toArray(),
  ]);

  const userMap = new Map(users.map((u) => [u._id.toString(), u]));
  const deptMap = new Map(departments.map((d) => [d._id.toString(), d.name]));

  return tickets.map((t) => {
    const creator = t.createdBy ? userMap.get(t.createdBy.toString()) : null;
    const assignee = userRole === 'Admin' && t.assignedTo ? userMap.get(t.assignedTo.toString()) : null;

    const base = {
      _id: t._id.toString(),
      ticketNumber: t.ticketNumber,
      title: t.title,
      description: t.description,
      category: t.category,
      priority: t.priority,
      status: t.status,
      departmentId: t.departmentId ? t.departmentId.toString() : null,
      departmentName: t.departmentId ? (deptMap.get(t.departmentId.toString()) || 'IT Support') : 'IT Support',
      createdBy: creator
        ? { _id: creator._id.toString(), name: creator.name, email: creator.email }
        : { _id: null, name: 'Unknown User' },
      dueDate: t.dueDate || null,
      attachments: (t.attachments || []).map((att) => ({
        filename: att.filename,
        originalName: att.originalName,
        mimeType: att.mimeType,
        size: att.size,
        uploadedAt: att.uploadedAt,
      })),
      createdAt: t.createdAt,
      updatedAt: t.updatedAt,
      resolvedAt: t.resolvedAt || null,
    };

    // Assignee control/field is exposed ONLY to Admins
    if (userRole === 'Admin') {
      base.assignedTo = assignee
        ? { _id: assignee._id.toString(), name: assignee.name, email: assignee.email, role: assignee.role }
        : null;
    }

    return base;
  });
}

/**
 * Generates the next sequential ticket number (e.g. TK-1008).
 */
async function generateNextTicketNumber(db) {
  const latest = await db
    .collection('tickets')
    .find({}, { projection: { ticketNumber: 1 } })
    .sort({ numericSeq: -1 })
    .limit(1)
    .toArray();

  const nextSeq = latest.length > 0 && typeof latest[0].numericSeq === 'number'
    ? latest[0].numericSeq + 1
    : 1008;

  return { numericSeq: nextSeq, ticketNumber: `TK-${nextSeq}` };
}

/**
 * GET /api/tickets
 * Lists tickets strictly scoped to the authenticated user's role.
 */
router.get('/', authenticate, async (req, res, next) => {
  try {
    const db = getDB();
    const {
      status,
      category,
      priority,
      departmentId,
      search,
      mine,
      unassigned,
      page = '1',
      limit = '25',
    } = req.query;

    const scopeFilter = buildRoleScopeFilter(req.user, { mineOnly: mine === 'true' });
    const conditions = [scopeFilter];

    if (req.user.role === 'Admin' && unassigned === 'true') {
      conditions.push({ assignedTo: null });
    }

    if (status && status !== 'All') {
      conditions.push({ status });
    }
    if (category && category !== 'All') {
      conditions.push({ category });
    }
    if (priority && priority !== 'All') {
      conditions.push({ priority });
    }
    if (departmentId && toObjectId(departmentId)) {
      conditions.push({ departmentId: toObjectId(departmentId) });
    }
    if (search && String(search).trim()) {
      const regex = new RegExp(String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      conditions.push({
        $or: [{ title: regex }, { ticketNumber: regex }, { description: regex }],
      });
    }

    const query = conditions.length > 1 ? { $and: conditions } : scopeFilter;
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 25));
    const skip = (pageNum - 1) * limitNum;

    const [tickets, total, statusAgg] = await Promise.all([
      db.collection('tickets')
        .find(query)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limitNum)
        .toArray(),
      db.collection('tickets').countDocuments(query),
      db.collection('tickets')
        .aggregate([
          { $match: scopeFilter },
          { $group: { _id: '$status', count: { $sum: 1 } } },
        ])
        .toArray(),
    ]);

    const statusCounts = { All: 0, Open: 0, 'In Progress': 0, 'On Hold': 0, Resolved: 0, Closed: 0 };
    for (const row of statusAgg) {
      statusCounts[row._id] = row.count;
      statusCounts.All += row.count;
    }

    const enriched = await enrichTickets(db, tickets, req.user.role);

    res.json({
      tickets: enriched,
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.max(1, Math.ceil(total / limitNum)),
      statusCounts,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/tickets/technicians
 * Admin-only endpoint listing available Technicians for ticket assignment dropdowns.
 */
router.get('/technicians', authenticate, requireRole('Admin'), async (_req, res, next) => {
  try {
    const db = getDB();
    const technicians = await db
      .collection('users')
      .find(
        { role: { $in: ['Technician', 'Admin'] }, status: 'Active' },
        { projection: { name: 1, email: 1, role: 1 } }
      )
      .sort({ role: -1, name: 1 })
      .toArray();

    res.json({
      technicians: technicians.map((u) => ({
        _id: u._id.toString(),
        name: u.name,
        email: u.email,
        role: u.role,
      })),
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/tickets/:id
 * Returns full ticket detail, messages, activity timeline, and read-only attachments.
 */
router.get('/:id', authenticate, async (req, res, next) => {
  try {
    const db = getDB();
    const ticket = await findTicketByParam(db, req.params.id);

    if (!ticket) {
      return res.status(404).json({ error: 'Ticket not found.' });
    }
    if (!canAccessTicket(req.user, ticket)) {
      return res.status(403).json({ error: 'You do not have permission to view this ticket.' });
    }

    const [enriched] = await enrichTickets(db, [ticket], req.user.role);
    const [messages, activity] = await Promise.all([
      db.collection('ticket_messages').find({ ticketId: ticket._id }).sort({ createdAt: 1 }).toArray(),
      db.collection('ticket_activity').find({ ticketId: ticket._id }).sort({ createdAt: 1 }).toArray(),
    ]);

    res.json({
      ticket: enriched,
      messages: messages.map((m) => ({
        _id: m._id.toString(),
        senderId: m.senderId ? m.senderId.toString() : null,
        senderName: m.senderName,
        senderRole: m.senderRole,
        body: m.body,
        createdAt: m.createdAt,
      })),
      activity: activity.map((a) => ({
        _id: a._id.toString(),
        action: a.action,
        field: a.field || null,
        oldValue: a.oldValue || null,
        newValue: a.newValue || null,
        actorName: a.actorName,
        actorRole: a.actorRole,
        createdAt: a.createdAt,
      })),
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/tickets
 * Creates a new ticket with optional image/PDF attachments (<= 5 MB each).
 */
router.post(
  '/',
  authenticate,
  ticketAttachmentUpload.array('attachments', 5),
  validateUploadedSignatures,
  async (req, res, next) => {
    try {
      const db = getDB();
      const { title, category, priority, description, departmentId } = req.body || {};

      const errors = validateTicketCreateInput({ title, category, priority, description });
      if (errors.length > 0) {
        // Clean up any uploaded files if validation fails
        for (const file of req.files || []) {
          fs.unlink(file.path, () => {});
        }
        return res.status(400).json({ error: errors[0], errors });
      }

      // Resolve department: explicit departmentId or user's own department
      let resolvedDeptId = toObjectId(departmentId) || req.user.departmentId;
      if (resolvedDeptId) {
        const deptExists = await db.collection('departments').findOne({ _id: resolvedDeptId });
        if (!deptExists) {
          return res.status(400).json({ error: 'Selected department does not exist.' });
        }
      }

      const { numericSeq, ticketNumber } = await generateNextTicketNumber(db);
      const now = new Date();
      const dueHours = priority === 'High' ? 4 : priority === 'Medium' ? 24 : 72;
      const dueDate = new Date(now.getTime() + dueHours * 60 * 60 * 1000);

      const attachments = (req.files || []).map((file) => ({
        filename: file.filename,
        originalName: file.originalname,
        mimeType: file.mimetype,
        size: file.size,
        uploadedBy: req.user._id,
        uploadedAt: now,
      }));

      const ticketDoc = {
        numericSeq,
        ticketNumber,
        title: String(title).trim(),
        description: String(description).trim(),
        category,
        priority,
        status: 'Open',
        departmentId: resolvedDeptId,
        createdBy: req.user._id,
        assignedTo: null,
        dueDate,
        attachments,
        firstResponseAt: null,
        resolvedAt: null,
        rating: null,
        createdAt: now,
        updatedAt: now,
      };

      const insertRes = await db.collection('tickets').insertOne(ticketDoc);
      const createdTicket = { ...ticketDoc, _id: insertRes.insertedId };

      // Record initial message & creation activity
      await Promise.all([
        db.collection('ticket_messages').insertOne({
          ticketId: createdTicket._id,
          senderId: req.user._id,
          senderName: req.user.name,
          senderRole: req.user.role,
          body: ticketDoc.description,
          createdAt: now,
        }),
        db.collection('ticket_activity').insertOne({
          ticketId: createdTicket._id,
          action: `Ticket created with ${priority} priority in ${category}`,
          field: 'status',
          oldValue: null,
          newValue: 'Open',
          actorId: req.user._id,
          actorName: req.user.name,
          actorRole: req.user.role,
          createdAt: now,
        }),
      ]);

      triggerImmediatePush('ticket-create');

      // Notify active Admins about the newly submitted ticket
      const adminUsers = await db
        .collection('users')
        .find({ role: 'Admin', status: 'Active' }, { projection: { _id: 1 } })
        .toArray();
      await createNotificationsForUsers(
        db,
        adminUsers.map((a) => a._id),
        {
          type: 'created',
          title: `New Ticket #${ticketNumber}`,
          message: `${req.user.name} submitted "${ticketDoc.title}" (${priority} • ${category})`,
          ticketId: createdTicket._id,
          ticketNumber,
          link: `/tickets/${ticketNumber}`,
          actorId: req.user._id,
        }
      );

      const [enriched] = await enrichTickets(db, [createdTicket], req.user.role);
      res.status(201).json({ ticket: enriched });
    } catch (err) {
      for (const file of req.files || []) {
        fs.unlink(file.path, () => {});
      }
      next(err);
    }
  }
);

/**
 * PATCH /api/tickets/:id
 * Updates ticket status, priority, category, or assignee with strict server-side RBAC:
 *  - status: Admin OR assigned Technician
 *  - assignedTo, priority, category: Admin ONLY
 * Every change is logged to ticket_activity with acting user and timestamp.
 */
router.patch('/:id', authenticate, async (req, res, next) => {
  try {
    const db = getDB();
    const ticket = await findTicketByParam(db, req.params.id);

    if (!ticket) {
      return res.status(404).json({ error: 'Ticket not found.' });
    }

    if (!canAccessTicket(req.user, ticket)) {
      return res.status(403).json({ error: 'You do not have permission to update this ticket.' });
    }

    if (req.user.role === 'Employee') {
      return res.status(403).json({
        error: 'Employees cannot modify ticket status, priority, category, or assignment.',
      });
    }

    const { status, priority, category, assignedTo } = req.body || {};
    const updates = {};
    const activityEntries = [];
    const now = new Date();

    // Admin-only fields: assignedTo, priority, category
    if (assignedTo !== undefined) {
      if (req.user.role !== 'Admin') {
        return res.status(403).json({ error: 'Only Admins may assign or reassign tickets.' });
      }
      if (assignedTo === null || assignedTo === '') {
        if (ticket.assignedTo) {
          updates.assignedTo = null;
          activityEntries.push({
            ticketId: ticket._id,
            action: 'Ticket unassigned',
            field: 'assignedTo',
            oldValue: ticket.assignedTo.toString(),
            newValue: 'Unassigned',
            actorId: req.user._id,
            actorName: req.user.name,
            actorRole: req.user.role,
            createdAt: now,
          });
        }
      } else {
        const assigneeId = toObjectId(assignedTo);
        if (!assigneeId) {
          return res.status(400).json({ error: 'Invalid technician user ID.' });
        }
        const targetUser = await db.collection('users').findOne({
          _id: assigneeId,
          role: { $in: ['Technician', 'Admin'] },
        });
        if (!targetUser) {
          return res.status(400).json({ error: 'Target assignee must be an active Technician or Admin.' });
        }
        if (!ticket.assignedTo || !ticket.assignedTo.equals(targetUser._id)) {
          const prevUser = ticket.assignedTo
            ? await db.collection('users').findOne({ _id: ticket.assignedTo }, { projection: { name: 1 } })
            : null;
          updates.assignedTo = targetUser._id;
          activityEntries.push({
            ticketId: ticket._id,
            action: `Assigned to ${targetUser.name}`,
            field: 'assignedTo',
            oldValue: prevUser?.name || 'Unassigned',
            newValue: targetUser.name,
            actorId: req.user._id,
            actorName: req.user.name,
            actorRole: req.user.role,
            createdAt: now,
          });
        }
      }
    }

    if (priority !== undefined) {
      if (req.user.role !== 'Admin') {
        return res.status(403).json({ error: 'Only Admins may change ticket priority.' });
      }
      if (!TICKET_PRIORITIES.includes(priority)) {
        return res.status(400).json({ error: `Priority must be one of: ${TICKET_PRIORITIES.join(', ')}.` });
      }
      if (priority !== ticket.priority) {
        updates.priority = priority;
        activityEntries.push({
          ticketId: ticket._id,
          action: `Priority changed from ${ticket.priority} to ${priority}`,
          field: 'priority',
          oldValue: ticket.priority,
          newValue: priority,
          actorId: req.user._id,
          actorName: req.user.name,
          actorRole: req.user.role,
          createdAt: now,
        });
      }
    }

    if (category !== undefined) {
      if (req.user.role !== 'Admin') {
        return res.status(403).json({ error: 'Only Admins may change ticket category.' });
      }
      if (!TICKET_CATEGORIES.includes(category)) {
        return res.status(400).json({ error: `Category must be one of: ${TICKET_CATEGORIES.join(', ')}.` });
      }
      if (category !== ticket.category) {
        updates.category = category;
        activityEntries.push({
          ticketId: ticket._id,
          action: `Category changed from ${ticket.category} to ${category}`,
          field: 'category',
          oldValue: ticket.category,
          newValue: category,
          actorId: req.user._id,
          actorName: req.user.name,
          actorRole: req.user.role,
          createdAt: now,
        });
      }
    }

    if (status !== undefined) {
      const isAssignedTech =
        req.user.role === 'Technician' && ticket.assignedTo && ticket.assignedTo.equals(req.user._id);
      if (req.user.role !== 'Admin' && !isAssignedTech) {
        return res.status(403).json({
          error: 'Only Admins or the assigned Technician may update ticket status.',
        });
      }
      if (!TICKET_STATUSES.includes(status)) {
        return res.status(400).json({ error: `Status must be one of: ${TICKET_STATUSES.join(', ')}.` });
      }
      if (status !== ticket.status) {
        updates.status = status;
        if (status === 'Resolved' || status === 'Closed') {
          updates.resolvedAt = ticket.resolvedAt || now;
          if (!ticket.firstResponseAt) {
            updates.firstResponseAt = now;
          }
          if (ticket.rating === null || ticket.rating === undefined) {
            updates.rating = 5;
          }
        } else {
          updates.resolvedAt = null;
        }
        activityEntries.push({
          ticketId: ticket._id,
          action: `Status changed from ${ticket.status} to ${status}`,
          field: 'status',
          oldValue: ticket.status,
          newValue: status,
          actorId: req.user._id,
          actorName: req.user.name,
          actorRole: req.user.role,
          createdAt: now,
        });
      }
    }

    if (Object.keys(updates).length === 0) {
      const [enriched] = await enrichTickets(db, [ticket], req.user.role);
      return res.json({ ticket: enriched });
    }

    updates.updatedAt = now;
    await db.collection('tickets').updateOne({ _id: ticket._id }, { $set: updates });

    if (activityEntries.length > 0) {
      await db.collection('ticket_activity').insertMany(activityEntries);
    }

    triggerImmediatePush('ticket-update');

    // Emit live notifications for assignment or status updates
    if (updates.assignedTo) {
      await createNotificationsForUsers(db, [updates.assignedTo], {
        type: 'assigned',
        title: `Assigned #${ticket.ticketNumber}`,
        message: `${req.user.name} assigned "${ticket.title}" to you.`,
        ticketId: ticket._id,
        ticketNumber: ticket.ticketNumber,
        link: `/tickets/${ticket.ticketNumber}`,
        prefKey: 'ticketAssigned',
        actorId: req.user._id,
      });
    }
    if (updates.status) {
      const effectiveAssignee = updates.assignedTo !== undefined ? updates.assignedTo : ticket.assignedTo;
      await createNotificationsForUsers(db, [ticket.createdBy, effectiveAssignee], {
        type: 'status',
        title: `#${ticket.ticketNumber} • ${updates.status}`,
        message: `${req.user.name} changed status of "${ticket.title}" to ${updates.status}.`,
        ticketId: ticket._id,
        ticketNumber: ticket.ticketNumber,
        link: `/tickets/${ticket.ticketNumber}`,
        prefKey: 'statusChanges',
        actorId: req.user._id,
      });
    }

    const updated = await db.collection('tickets').findOne({ _id: ticket._id });
    const [enriched] = await enrichTickets(db, [updated], req.user.role);
    res.json({ ticket: enriched });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/tickets/:id/messages
 * Appends a live chat message to the ticket conversation timeline.
 */
router.post('/:id/messages', authenticate, async (req, res, next) => {
  try {
    const db = getDB();
    const ticket = await findTicketByParam(db, req.params.id);

    if (!ticket) {
      return res.status(404).json({ error: 'Ticket not found.' });
    }
    if (!canAccessTicket(req.user, ticket)) {
      return res.status(403).json({ error: 'You do not have permission to post on this ticket.' });
    }

    const body = typeof req.body?.body === 'string' ? req.body.body.trim() : '';
    if (!body) {
      return res.status(400).json({ error: 'Message cannot be empty.' });
    }

    const now = new Date();
    const messageDoc = {
      ticketId: ticket._id,
      senderId: req.user._id,
      senderName: req.user.name,
      senderRole: req.user.role,
      body,
      createdAt: now,
    };

    const insertRes = await db.collection('ticket_messages').insertOne(messageDoc);

    const ticketUpdates = { updatedAt: now };
    if (!ticket.firstResponseAt && (req.user.role === 'Technician' || req.user.role === 'Admin')) {
      ticketUpdates.firstResponseAt = now;
    }

    await db.collection('tickets').updateOne({ _id: ticket._id }, { $set: ticketUpdates });
    triggerImmediatePush('ticket-message');

    // Notify ticket participants (and active Admins if Employee replies on an unassigned ticket)
    const msgRecipients = [ticket.createdBy, ticket.assignedTo];
    if (!ticket.assignedTo || req.user.role === 'Employee') {
      const adminList = await db
        .collection('users')
        .find({ role: 'Admin', status: 'Active' }, { projection: { _id: 1 } })
        .toArray();
      msgRecipients.push(...adminList.map((a) => a._id));
    }
    await createNotificationsForUsers(db, msgRecipients, {
      type: 'message',
      title: `New message on #${ticket.ticketNumber}`,
      message: `${req.user.name}: ${body.length > 80 ? `${body.slice(0, 77)}...` : body}`,
      ticketId: ticket._id,
      ticketNumber: ticket.ticketNumber,
      link: `/tickets/${ticket.ticketNumber}`,
      prefKey: 'emailOnReply',
      actorId: req.user._id,
    });

    res.status(201).json({
      message: {
        _id: insertRes.insertedId.toString(),
        senderId: req.user._id.toString(),
        senderName: req.user.name,
        senderRole: req.user.role,
        body,
        createdAt: now,
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/tickets/:id/attachments/:filename
 * Streams a read-only attachment file after verifying ticket access.
 */
router.get('/:id/attachments/:filename', authenticate, async (req, res, next) => {
  try {
    const db = getDB();
    const ticket = await findTicketByParam(db, req.params.id);

    if (!ticket) {
      return res.status(404).json({ error: 'Ticket not found.' });
    }
    if (!canAccessTicket(req.user, ticket)) {
      return res.status(403).json({ error: 'You do not have permission to download this attachment.' });
    }

    const safeFilename = path.basename(req.params.filename);
    const attachment = (ticket.attachments || []).find((a) => a.filename === safeFilename);
    if (!attachment) {
      return res.status(404).json({ error: 'Attachment not found on this ticket.' });
    }

    const filePath = path.join(env.uploadDir, safeFilename);
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'Attachment file is missing from storage.' });
    }

    const safeDownloadName = path
      .basename(attachment.originalName || safeFilename)
      .replace(/["\r\n]/g, '_');
    res.setHeader('Content-Type', attachment.mimeType || 'application/octet-stream');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'");
    res.setHeader('Content-Disposition', `attachment; filename="${safeDownloadName}"`);
    fs.createReadStream(filePath).pipe(res);
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/tickets/:id
 * Admin-only soft deletion: moves ticket, messages, activity logs, and attachments
 * into the Admin Recycle Bin (recoverable for 30 days).
 */
router.delete('/:id', authenticate, requireRole('Admin'), async (req, res, next) => {
  try {
    const db = getDB();
    const ticket = await findTicketByParam(db, req.params.id);

    if (!ticket) {
      return res.status(404).json({ error: 'Ticket not found.' });
    }

    const archived = await archiveTicketToRecycleBin(db, ticket, req.user);
    triggerImmediatePush('ticket-recycle');

    res.json({
      deleted: true,
      recycled: true,
      recycleId: archived.recycleId,
      ticketNumber: ticket.ticketNumber,
      expiresAt: archived.expiresAt,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
