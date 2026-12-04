import { connectDatabase, disconnectDatabase } from '../config/database';
import { env } from '../config/env';
import { runDemoSeed } from '../seed/demo';

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const clean = args.includes('--clean');
  const force = args.includes('--force');

  // Demo data is for local / staging testing only. Refuse to seed production
  // unless explicitly forced.
  if (env.NODE_ENV === 'production' && !force) {
    throw new Error(
      'Refusing to seed demo data in production. Pass --force to override.',
    );
  }

  await connectDatabase();
  try {
    await runDemoSeed({ clean });
  } finally {
    await disconnectDatabase();
  }
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('[seed] failed:', err);
    process.exit(1);
  });