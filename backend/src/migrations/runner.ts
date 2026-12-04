/**
 * Minimal, dependency-free migration runner.
 *
 * Each migration is a module that default-exports an async `up()` function.
 * Applied migrations are recorded in the `Migration` collection, so running the
 * runner repeatedly only executes files that have not run yet. Individual
 * migrations are expected to be idempotent regardless.
 */

export interface MigrationModule {
  /** Human-readable name; defaults to the file order key when omitted. */
  name?: string;
  up: () => Promise<void>;
}

type MigrationLoader = () => Promise<{ default: MigrationModule }>;

interface MigrationEntry {
  name: string;
  load: MigrationLoader;
}

// Ordered registry. Add new files at the END with the next numeric prefix.
const REGISTRY: MigrationEntry[] = [
  {
    name: '001-seed-achievements',
    load: () => import('./001-seed-achievements'),
  },
];

export async function runMigrations(): Promise<string[]> {
  const { Migration } = await import('./model');

  const applied = new Set(
    (await Migration.find({}).lean()).map((m) => m.name),
  );

  const ran: string[] = [];

  for (const entry of REGISTRY) {
    if (applied.has(entry.name)) continue;

    const mod = await entry.load();
    const name = mod.default.name ?? entry.name;

    await mod.default.up();

    // Record after a successful up() so a failed migration retries next run.
    await Migration.updateOne(
      { name },
      { $setOnInsert: { name, appliedAt: new Date() } },
      { upsert: true },
    );

    ran.push(name);
    console.log(`[migrate] applied ${name}`);
  }

  if (ran.length === 0) {
    console.log('[migrate] nothing to apply — database is up to date');
  }

  return ran;
}