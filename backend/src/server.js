import 'dotenv/config';
import { connectDB } from './config/db.js';
import { createApp } from './index.js';
import { EventRequirement } from './models/EventRequirement.js';
import { resetAndSeedDatabase } from './services/seedService.js';

const PORT = Number(process.env.PORT || 5001);

async function startServer() {
  await connectDB();

  // Auto-seed on first startup if empty so the dashboard works out-of-the-box.
  const existingCount = await EventRequirement.countDocuments();
  if (existingCount === 0) {
    const seeded = await resetAndSeedDatabase();
    console.log('Database was empty — auto-seeded:', seeded);
  }

  const app = createApp();
  app.listen(PORT, () => {
    console.log(`GoPratle backend API listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start backend server:', err);
  process.exit(1);
});
