/**
 * Real-time Notification creation helper.
 * Persists role-targeted, preference-respecting notifications in MongoDB (`notifications`)
 * whenever tickets are created, assigned, updated, or receive new chat messages.
 */
import { ObjectId } from 'mongodb';

/**
 * Inserts notifications for unique recipient user IDs while respecting each user's
 * notification toggle settings (`emailOnReply`, `statusChanges`, `ticketAssigned`).
 */
export async function createNotificationsForUsers(
  db,
  recipientIds,
  {
    type = 'ticket',
    title,
    message,
    ticketId = null,
    ticketNumber = null,
    link = '/tickets',
    prefKey = null,
    actorId = null,
  }
) {
  const uniqueIds = [];
  const seen = new Set();
  for (const rawId of recipientIds || []) {
    if (!rawId) continue;
    const str = rawId.toString();
    if (actorId && str === actorId.toString()) continue;
    if (seen.has(str)) continue;
    seen.add(str);
    try {
      uniqueIds.push(new ObjectId(str));
    } catch {
      // skip invalid ObjectId
    }
  }

  if (uniqueIds.length === 0) return 0;

  const users = await db
    .collection('users')
    .find(
      { _id: { $in: uniqueIds }, status: 'Active' },
      { projection: { _id: 1, notifications: 1 } }
    )
    .toArray();

  const now = new Date();
  const docs = [];
  for (const u of users) {
    if (prefKey && u.notifications && u.notifications[prefKey] === false) {
      continue;
    }
    docs.push({
      userId: u._id,
      type,
      title,
      message,
      ticketId: ticketId || null,
      ticketNumber: ticketNumber || null,
      link,
      read: false,
      createdAt: now,
    });
  }

  if (docs.length === 0) return 0;
  await db.collection('notifications').insertMany(docs);
  return docs.length;
}
