import mongoose from 'mongoose';

let cached = global.__t0DashboardMongo;

if (!cached) {
  cached = global.__t0DashboardMongo = { conn: null, promise: null };
}

export async function connectDashboardDb() {
  if (cached.conn) return cached.conn;

  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error('MONGODB_URI is missing.');
  }

  if (!cached.promise) {
    cached.promise = mongoose.connect(uri, {
      bufferCommands: false,
      serverSelectionTimeoutMS: 10000,
    });
  }

  cached.conn = await cached.promise;
  return cached.conn;
}
