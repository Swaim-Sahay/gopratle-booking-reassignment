import mongoose from 'mongoose';

let cachedPromise = null;

function resolveMongoUri(uri) {
  const resolved =
    uri ||
    process.env.MONGODB_URI ||
    (process.env.VERCEL ? null : 'mongodb://127.0.0.1:27017/gopratle_bookings');

  if (!resolved) {
    throw new Error('MONGODB_URI environment variable is not configured.');
  }
  return resolved;
}

export async function connectDB(uri) {
  const resolvedUri = resolveMongoUri(uri);

  if (mongoose.connection.readyState === 1) {
    try {
      await mongoose.connection.db.admin().ping();
      return mongoose.connection;
    } catch {
      // Underlying TCP socket went stale/EPIPE while Lambda was frozen; reset cleanly.
      cachedPromise = null;
      await mongoose.disconnect().catch(() => {});
    }
  }

  if (mongoose.connection.readyState !== 2 || !cachedPromise) {
    mongoose.set('strictQuery', true);
    cachedPromise = mongoose
      .connect(resolvedUri, {
        serverSelectionTimeoutMS: 5000,
        socketTimeoutMS: 15000,
        maxPoolSize: 5,
        maxIdleTimeMS: 10000,
      })
      .catch((err) => {
        cachedPromise = null;
        throw err;
      });
  }

  await cachedPromise;

  if (mongoose.connection.readyState !== 1) {
    cachedPromise = null;
    await mongoose.disconnect().catch(() => {});
    await mongoose.connect(resolvedUri, {
      serverSelectionTimeoutMS: 5000,
      socketTimeoutMS: 15000,
      maxPoolSize: 5,
      maxIdleTimeMS: 10000,
    });
  }

  return mongoose.connection;
}

export async function forceReconnectDB(uri) {
  cachedPromise = null;
  await mongoose.disconnect().catch(() => {});
  return connectDB(uri);
}

export function isTransientSocketError(err) {
  const msg = (err?.message || '').toLowerCase();
  const name = err?.name || '';
  return (
    name === 'MongoNetworkError' ||
    name === 'MongoServerSelectionError' ||
    msg.includes('epipe') ||
    msg.includes('econnreset') ||
    msg.includes('topology is closed') ||
    msg.includes('socket')
  );
}
