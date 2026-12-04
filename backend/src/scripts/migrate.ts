import { connectDatabase, disconnectDatabase } from '../config/database';
import { runMigrations } from '../migrations/runner';

async function main(): Promise<void> {
  await connectDatabase();
  try {
    await runMigrations();
  } finally {
    await disconnectDatabase();
  }
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('[migrate] failed:', err);
    process.exit(1);
  });