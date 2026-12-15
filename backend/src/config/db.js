import mongoose from 'mongoose';

let cachedPromise = null;

export async function connectDB(uri) {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  const resolvedUri =
    uri ||
    process.env.MONGODB_URI ||
    (process.env.VERCEL ? null : 'mongodb://127.0.0.1:27017/gopratle_bookings');

  if (!resolvedUri) {
    throw new Error('MONGODB_URI environment variable is not configured.');
  }

  // Only reuse an in-flight promise when Mongoose is actively connecting (readyState === 2).
  // If an idle serverless socket dropped (readyState 0 or 3), discard the stale cachedPromise.
  if (mongoose.connection.readyState !== 2 || !cachedPromise) {
    mongoose.set('strictQuery', true);
    cachedPromise = mongoose
      .connect(resolvedUri, {
        serverSelectionTimeoutMS: 5000,
      })
      .catch((err) => {
        cachedPromise = null;
        throw err;
      });
  }

  await cachedPromise;

  if (mongoose.connection.readyState !== 1) {
    cachedPromise = null;
    await mongoose.connect(resolvedUri, { serverSelectionTimeoutMS: 5000 });
  }

  return mongoose.connection;
}
