import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDB } from './config/db.js';
import { resetAndSeedDatabase } from './services/seedService.js';

async function main() {
  await connectDB();
  const result = await resetAndSeedDatabase();
  console.log('Seeded database:', result);
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
