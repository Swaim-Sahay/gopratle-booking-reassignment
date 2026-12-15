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

  if (!cachedPromise) {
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
  return mongoose.connection;
}
