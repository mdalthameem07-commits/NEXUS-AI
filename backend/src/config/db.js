/**
 * Shared native MongoDB driver connection module.
 * All database access across routes, services, and scripts uses this single client.
 */
import { MongoClient } from 'mongodb';
import env from './env.js';

let client = null;
let dbInstance = null;

/**
 * Connects to MongoDB if not already connected and ensures core indexes exist.
 * @returns {Promise<import('mongodb').Db>}
 */
export async function connectDB() {
  if (dbInstance) {
    return dbInstance;
  }

  client = new MongoClient(env.mongodbUri, {
    maxPoolSize: 20,
    serverSelectionTimeoutMS: 5000,
  });

  await client.connect();
  dbInstance = client.db(env.mongodbDbName);

  // Create indexes idempotently for fast lookups and unique constraints
  await Promise.all([
    dbInstance.collection('users').createIndex({ email: 1 }, { unique: true }),
    dbInstance.collection('departments').createIndex({ name: 1 }, { unique: true }),
    dbInstance.collection('tickets').createIndex({ ticketNumber: 1 }, { unique: true }),
    dbInstance.collection('tickets').createIndex({ createdBy: 1, createdAt: -1 }),
    dbInstance.collection('tickets').createIndex({ assignedTo: 1, createdAt: -1 }),
    dbInstance.collection('tickets').createIndex({ updatedAt: 1 }),
    dbInstance.collection('tickets').createIndex({ departmentId: 1 }),
    dbInstance.collection('assets').createIndex({ assetTag: 1 }, { unique: true }),
    dbInstance.collection('kb_articles').createIndex({ category: 1 }),
    dbInstance.collection('ai_conversations').createIndex({ userId: 1, channel: 1 }, { unique: true }),
    dbInstance.collection('recycle_bin').createIndex({ deletedAt: -1 }),
    dbInstance.collection('recycle_bin').createIndex({ itemType: 1, expiresAt: 1 }),
    dbInstance.collection('notifications').createIndex({ userId: 1, read: 1, createdAt: -1 }),
  ]);

  return dbInstance;
}

/**
 * Returns the active MongoDB database instance.
 * @returns {import('mongodb').Db}
 */
export function getDB() {
  if (!dbInstance) {
    throw new Error('Database not initialized. Call connectDB() before accessing collections.');
  }
  return dbInstance;
}

/**
 * Gracefully closes the MongoDB connection.
 */
export async function closeDB() {
  if (client) {
    await client.close();
    client = null;
    dbInstance = null;
  }
}
