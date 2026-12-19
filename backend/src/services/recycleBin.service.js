/**
 * Admin Recycle Bin service.
 * Soft-deletes Tickets (with full messages, activity log, and disk attachments),
 * Knowledge Base articles, and User accounts into MongoDB `recycle_bin` for 30 days,
 * allowing full restoration into their original collection or permanent purge.
 */
import fs from 'fs';
import path from 'path';
import env from '../config/env.js';
import { triggerImmediatePush } from './powerbi.service.js';
import { toObjectId } from './validation.service.js';

export const RECYCLE_RETENTION_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Safely deletes uploaded attachment files from disk when permanently purging a ticket.
 */
function unlinkAttachments(attachments = []) {
  for (const att of attachments || []) {
    if (!att?.filename) continue;
    const filePath = path.join(env.uploadDir, path.basename(att.filename));
    fs.unlink(filePath, () => {});
  }
}

/**
 * Removes expired Recycle Bin items (older than 30 days) and cleans up their disk files.
 */
export async function purgeExpiredRecycleItems(db) {
  const now = new Date();
  const expired = await db
    .collection('recycle_bin')
    .find({ expiresAt: { $lte: now } })
    .toArray();

  if (expired.length === 0) {
    return 0;
  }

  for (const item of expired) {
    if (item.itemType === 'ticket') {
      unlinkAttachments(item.payload?.ticket?.attachments);
    }
  }

  const ids = expired.map((item) => item._id);
  const res = await db.collection('recycle_bin').deleteMany({ _id: { $in: ids } });
  return res.deletedCount || 0;
}

/**
 * Moves a ticket and its related messages & activity timeline into the Admin Recycle Bin.
 * Preserves attachment files on disk until permanently purged or expired.
 */
export async function archiveTicketToRecycleBin(db, ticket, actor) {
  const [messages, activity, dept, assignee, creator] = await Promise.all([
    db.collection('ticket_messages').find({ ticketId: ticket._id }).sort({ createdAt: 1 }).toArray(),
    db.collection('ticket_activity').find({ ticketId: ticket._id }).sort({ createdAt: 1 }).toArray(),
    ticket.departmentId ? db.collection('departments').findOne({ _id: ticket.departmentId }) : null,
    ticket.assignedTo ? db.collection('users').findOne({ _id: ticket.assignedTo }, { projection: { name: 1 } }) : null,
    ticket.createdBy ? db.collection('users').findOne({ _id: ticket.createdBy }, { projection: { name: 1 } }) : null,
  ]);

  const deletedAt = new Date();
  const expiresAt = new Date(deletedAt.getTime() + RECYCLE_RETENTION_DAYS * DAY_MS);

  const recycleDoc = {
    itemType: 'ticket',
    itemId: ticket._id,
    ticketNumber: ticket.ticketNumber,
    title: ticket.title,
    category: ticket.category,
    status: ticket.status,
    priority: ticket.priority,
    departmentId: ticket.departmentId || null,
    departmentName: dept?.name || 'IT Support',
    assignedTo: ticket.assignedTo || null,
    assigneeName: assignee?.name || 'Unassigned',
    createdByName: creator?.name || 'Unknown',
    attachmentCount: Array.isArray(ticket.attachments) ? ticket.attachments.length : 0,
    messageCount: messages.length,
    deletedBy: actor._id,
    deletedByName: actor.name,
    deletedAt,
    expiresAt,
    payload: {
      ticket,
      messages,
      activity,
    },
  };

  const insertRes = await db.collection('recycle_bin').insertOne(recycleDoc);

  await Promise.all([
    db.collection('tickets').deleteOne({ _id: ticket._id }),
    db.collection('ticket_messages').deleteMany({ ticketId: ticket._id }),
    db.collection('ticket_activity').deleteMany({ ticketId: ticket._id }),
  ]);

  return {
    recycleId: insertRes.insertedId.toString(),
    ticketNumber: ticket.ticketNumber,
    expiresAt,
  };
}

/**
 * Moves a Knowledge Base article into the Admin Recycle Bin for 30-day recovery.
 */
export async function archiveKbToRecycleBin(db, article, actor) {
  const deletedAt = new Date();
  const expiresAt = new Date(deletedAt.getTime() + RECYCLE_RETENTION_DAYS * DAY_MS);

  const recycleDoc = {
    itemType: 'kb',
    itemId: article._id,
    ticketNumber: null,
    title: article.title,
    category: article.category,
    status: 'Published',
    priority: null,
    departmentId: null,
    departmentName: null,
    assignedTo: null,
    assigneeName: null,
    createdByName: article.authorName || 'IT Support Team',
    attachmentCount: 0,
    messageCount: 0,
    deletedBy: actor._id,
    deletedByName: actor.name,
    deletedAt,
    expiresAt,
    payload: {
      article,
    },
  };

  const insertRes = await db.collection('recycle_bin').insertOne(recycleDoc);
  await db.collection('kb_articles').deleteOne({ _id: article._id });

  return {
    recycleId: insertRes.insertedId.toString(),
    title: article.title,
    expiresAt,
  };
}

/**
 * Moves a deleted User account into the Admin Recycle Bin for 30-day recovery.
 * Active ticket assignments are cleared cleanly while preserving created-by history.
 */
export async function archiveUserToRecycleBin(db, targetUser, actor) {
  const deletedAt = new Date();
  const expiresAt = new Date(deletedAt.getTime() + RECYCLE_RETENTION_DAYS * DAY_MS);

  const [dept, aiConversations, ticketUnassignRes] = await Promise.all([
    targetUser.departmentId
      ? db.collection('departments').findOne({ _id: targetUser.departmentId })
      : null,
    db.collection('ai_conversations').find({ userId: targetUser._id }).toArray(),
    db.collection('tickets').updateMany(
      { assignedTo: targetUser._id },
      { $set: { assignedTo: null, updatedAt: deletedAt } }
    ),
  ]);

  const recycleDoc = {
    itemType: 'user',
    itemId: targetUser._id,
    ticketNumber: null,
    title: targetUser.name,
    email: targetUser.email,
    userRole: targetUser.role,
    category: targetUser.role,
    status: targetUser.status || 'Active',
    priority: null,
    departmentId: targetUser.departmentId || null,
    departmentName: dept?.name || 'IT Support',
    assignedTo: null,
    assigneeName: null,
    createdByName: targetUser.email,
    attachmentCount: 0,
    messageCount: aiConversations.length,
    unassignedTicketCount: ticketUnassignRes.modifiedCount || 0,
    deletedBy: actor._id,
    deletedByName: actor.name,
    deletedAt,
    expiresAt,
    payload: {
      user: targetUser,
      aiConversations,
    },
  };

  const insertRes = await db.collection('recycle_bin').insertOne(recycleDoc);

  await Promise.all([
    db.collection('notifications').deleteMany({ userId: targetUser._id }),
    db.collection('ai_conversations').deleteMany({ userId: targetUser._id }),
    db.collection('users').deleteOne({ _id: targetUser._id }),
  ]);

  return {
    recycleId: insertRes.insertedId.toString(),
    name: targetUser.name,
    email: targetUser.email,
    expiresAt,
  };
}

/**
 * Resolves a restored entity's departmentId, falling back to 'IT Support' or first active dept.
 */
async function resolveRestoredDepartment(db, originalDeptId, warnings, entityLabel) {
  if (originalDeptId) {
    const deptExists = await db.collection('departments').findOne({ _id: originalDeptId });
    if (deptExists) {
      return { departmentId: originalDeptId };
    }
  }

  const fallbackDept =
    (await db.collection('departments').findOne({ name: 'IT Support' })) ||
    (await db.collection('departments').findOne({}));
  if (!fallbackDept) {
    return {
      error: `Cannot restore ${entityLabel} because no active department exists.`,
    };
  }
  warnings.push(`Original department was removed; restored to "${fallbackDept.name}".`);
  return { departmentId: fallbackDept._id };
}

/**
 * Lists non-expired Recycle Bin items and summary counts for Admin review.
 */
export async function listRecycleBinItems(db, { type = 'All', search = '' } = {}) {
  await purgeExpiredRecycleItems(db);

  const filter = {};
  if (type === 'ticket' || type === 'kb' || type === 'user') {
    filter.itemType = type;
  }

  const trimmed = String(search || '').trim();
  if (trimmed) {
    const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'i');
    filter.$or = [
      { title: regex },
      { email: regex },
      { userRole: regex },
      { ticketNumber: regex },
      { category: regex },
      { departmentName: regex },
      { deletedByName: regex },
      { assigneeName: regex },
    ];
  }

  const [docs, ticketCount, kbCount, userCount] = await Promise.all([
    db
      .collection('recycle_bin')
      .find(filter, { projection: { payload: 0 } })
      .sort({ deletedAt: -1 })
      .toArray(),
    db.collection('recycle_bin').countDocuments({ itemType: 'ticket' }),
    db.collection('recycle_bin').countDocuments({ itemType: 'kb' }),
    db.collection('recycle_bin').countDocuments({ itemType: 'user' }),
  ]);

  const nowMs = Date.now();
  const items = docs.map((doc) => ({
    _id: doc._id.toString(),
    itemType: doc.itemType,
    itemId: doc.itemId?.toString?.() || '',
    ticketNumber: doc.ticketNumber || null,
    title: doc.title,
    email: doc.email || null,
    userRole: doc.userRole || null,
    category: doc.category,
    status: doc.status || null,
    priority: doc.priority || null,
    departmentName: doc.departmentName || null,
    assigneeName: doc.assigneeName || null,
    createdByName: doc.createdByName || null,
    attachmentCount: doc.attachmentCount || 0,
    messageCount: doc.messageCount || 0,
    unassignedTicketCount: doc.unassignedTicketCount || 0,
    deletedByName: doc.deletedByName || 'Administrator',
    deletedAt: doc.deletedAt,
    expiresAt: doc.expiresAt,
    daysRemaining: Math.max(0, Math.ceil((new Date(doc.expiresAt).getTime() - nowMs) / DAY_MS)),
  }));

  return {
    items,
    counts: {
      total: ticketCount + kbCount + userCount,
      tickets: ticketCount,
      kb: kbCount,
      users: userCount,
    },
  };
}

/**
 * Restores a Recycle Bin item back into its original collection (with safe reference fallbacks).
 */
export async function restoreRecycleBinItem(db, recycleId, actor) {
  await purgeExpiredRecycleItems(db);

  const objId = toObjectId(recycleId);
  if (!objId) {
    return { status: 400, error: 'Invalid Recycle Bin item ID.' };
  }

  const item = await db.collection('recycle_bin').findOne({ _id: objId });
  if (!item) {
    return { status: 404, error: 'Recycle Bin item not found or expired.' };
  }

  const warnings = [];
  const now = new Date();

  if (item.itemType === 'ticket') {
    const ticket = item.payload?.ticket;
    if (!ticket) {
      return { status: 500, error: 'Corrupted ticket snapshot in Recycle Bin.' };
    }

    const existingConflict = await db.collection('tickets').findOne({
      $or: [{ _id: ticket._id }, { ticketNumber: ticket.ticketNumber }],
    });
    if (existingConflict) {
      return {
        status: 409,
        error: `Ticket ${ticket.ticketNumber} already exists in active tickets.`,
      };
    }

    // Verify original department still exists; otherwise assign default department
    const deptResolution = await resolveRestoredDepartment(
      db,
      ticket.departmentId || null,
      warnings,
      'ticket'
    );
    if (deptResolution.error) {
      return { status: 400, error: deptResolution.error };
    }
    const resolvedDeptId = deptResolution.departmentId;

    // Verify original assignee still exists; otherwise restore as Unassigned
    let resolvedAssignedTo = ticket.assignedTo || null;
    if (resolvedAssignedTo) {
      const assigneeExists = await db.collection('users').findOne({ _id: resolvedAssignedTo });
      if (!assigneeExists) {
        resolvedAssignedTo = null;
        warnings.push('Original assignee account no longer exists; restored as Unassigned.');
      }
    }

    const restoredTicket = {
      ...ticket,
      departmentId: resolvedDeptId,
      assignedTo: resolvedAssignedTo,
      updatedAt: now,
    };

    await db.collection('tickets').insertOne(restoredTicket);

    const messages = item.payload?.messages || [];
    if (messages.length > 0) {
      await db.collection('ticket_messages').insertMany(messages);
    }

    const existingActivity = item.payload?.activity || [];
    const restoreActivity = {
      ticketId: restoredTicket._id,
      actorId: actor._id,
      actorName: actor.name,
      action: 'Restored',
      details:
        warnings.length > 0
          ? `Ticket restored from Recycle Bin by ${actor.name} (${warnings.join(' ')})`
          : `Ticket restored from Recycle Bin by ${actor.name}`,
      createdAt: now,
    };

    await db.collection('ticket_activity').insertMany([...existingActivity, restoreActivity]);
    await db.collection('recycle_bin').deleteOne({ _id: item._id });

    triggerImmediatePush('ticket-restore');

    return {
      status: 200,
      restored: true,
      itemType: 'ticket',
      ticketNumber: restoredTicket.ticketNumber,
      title: restoredTicket.title,
      warnings,
    };
  }

  if (item.itemType === 'kb') {
    const article = item.payload?.article;
    if (!article) {
      return { status: 500, error: 'Corrupted Knowledge Base snapshot in Recycle Bin.' };
    }

    let restoredSlug = article.slug;
    const slugTaken = restoredSlug
      ? await db.collection('kb_articles').findOne({ slug: restoredSlug })
      : null;
    if (slugTaken) {
      restoredSlug = `${restoredSlug}-restored-${Date.now().toString().slice(-4)}`;
      warnings.push('Article slug matched an existing entry and was adjusted automatically.');
    }

    const restoredArticle = {
      ...article,
      slug: restoredSlug,
      updatedAt: now,
    };

    await db.collection('kb_articles').insertOne(restoredArticle);
    await db.collection('recycle_bin').deleteOne({ _id: item._id });

    return {
      status: 200,
      restored: true,
      itemType: 'kb',
      title: restoredArticle.title,
      warnings,
    };
  }

  if (item.itemType === 'user') {
    const archivedUser = item.payload?.user;
    if (!archivedUser) {
      return { status: 500, error: 'Corrupted user snapshot in Recycle Bin.' };
    }

    const normalizedEmail = String(archivedUser.email || '').trim().toLowerCase();
    const existingConflict = await db.collection('users').findOne({
      $or: [{ _id: archivedUser._id }, { email: normalizedEmail }],
    });
    if (existingConflict) {
      return {
        status: 409,
        error: `A user account with email "${normalizedEmail}" already exists.`,
      };
    }

    const deptResolution = await resolveRestoredDepartment(
      db,
      archivedUser.departmentId || null,
      warnings,
      'user'
    );
    if (deptResolution.error) {
      return { status: 400, error: deptResolution.error };
    }

    const restoredUser = {
      ...archivedUser,
      email: normalizedEmail,
      departmentId: deptResolution.departmentId,
      updatedAt: now,
    };

    await db.collection('users').insertOne(restoredUser);

    const aiConversations = Array.isArray(item.payload?.aiConversations)
      ? item.payload.aiConversations
      : [];
    if (aiConversations.length > 0) {
      await db
        .collection('ai_conversations')
        .insertMany(aiConversations, { ordered: false })
        .catch(() => {});
    }

    await db.collection('recycle_bin').deleteOne({ _id: item._id });

    if ((item.unassignedTicketCount || 0) > 0) {
      warnings.push(
        `${item.unassignedTicketCount} previously assigned ticket(s) remain Unassigned and can be reassigned if needed.`
      );
    }

    return {
      status: 200,
      restored: true,
      itemType: 'user',
      title: restoredUser.name,
      email: restoredUser.email,
      role: restoredUser.role,
      warnings,
    };
  }

  return { status: 400, error: `Unsupported Recycle Bin item type "${item.itemType}".` };
}

/**
 * Permanently deletes one item from the Recycle Bin and unlinks any disk attachments.
 */
export async function permanentlyDeleteRecycleItem(db, recycleId) {
  const objId = toObjectId(recycleId);
  if (!objId) {
    return { status: 400, error: 'Invalid Recycle Bin item ID.' };
  }

  const item = await db.collection('recycle_bin').findOne({ _id: objId });
  if (!item) {
    return { status: 404, error: 'Recycle Bin item not found.' };
  }

  if (item.itemType === 'ticket') {
    unlinkAttachments(item.payload?.ticket?.attachments);
  }

  await db.collection('recycle_bin').deleteOne({ _id: objId });
  return { status: 200, deleted: true, title: item.title, itemType: item.itemType };
}

/**
 * Permanently purges all items (or filtered by type) in the Recycle Bin.
 */
export async function emptyRecycleBin(db, type = 'All') {
  const filter = {};
  if (type === 'ticket' || type === 'kb' || type === 'user') {
    filter.itemType = type;
  }

  const items = await db.collection('recycle_bin').find(filter).toArray();
  for (const item of items) {
    if (item.itemType === 'ticket') {
      unlinkAttachments(item.payload?.ticket?.attachments);
    }
  }

  const res = await db.collection('recycle_bin').deleteMany(filter);
  return { deletedCount: res.deletedCount || 0 };
}
