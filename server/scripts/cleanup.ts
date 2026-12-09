/**
 * Cleanup script — permanently removes soft-deleted records.
 *
 * Run on deploy (or via cron in the future) to purge records flagged
 * with deletedUTC set.
 *
 * Usage: npx tsx server/scripts/cleanup.ts
 */
import { promises as fs } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const DATA_DIR = join(__dirname, '../../data');

interface Social {
  id: string;
  deletedUTC?: string | null;
}

interface Payment {
  id: string;
  socialId: string;
}

interface Attendance {
  paymentId: string;
}

async function readJson<T>(filePath: string): Promise<T> {
  return fs.readFile(filePath, 'utf8').then(JSON.parse);
}

async function writeJson(filePath: string, data: unknown): Promise<void> {
  await fs.mkdir(dirname(filePath), { recursive: true });
  const tmp = `${filePath}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(data, null, 2), 'utf8');
  await fs.rename(tmp, filePath);
}

async function cleanup(): Promise<number> {
  // Read socials
  let socials: Social[] = [];
  try {
    socials = await readJson<Social[]>(join(DATA_DIR, 'socials.json'));
    if (!Array.isArray(socials)) socials = [];
  } catch {
    // File doesn't exist yet
  }

  // Find soft-deleted social IDs
  const deletedIds = new Set(
    socials.filter((s) => s.deletedUTC).map((s) => s.id)
  );

  if (deletedIds.size === 0) {
    console.log('Cleanup: nothing to do.');
    return 0;
  }

  // Remove deleted socials from socials.json
  const remainingSocials = socials.filter((s) => !deletedIds.has(s.id));
  await writeJson(join(DATA_DIR, 'socials.json'), remainingSocials);

  // Cascade: delete payments files for deleted socials
  for (const socialId of deletedIds) {
    const paymentsPath = join(DATA_DIR, `${socialId}.json`);
    try {
      await fs.unlink(paymentsPath);
    } catch {
      // File may not exist (no payments)
    }
  }

  // Cascade: read attendances and remove those for deleted payments
  let attendances: Attendance[] = [];
  try {
    attendances = await readJson<Attendance[]>(join(DATA_DIR, 'attendances.json'));
    if (!Array.isArray(attendances)) attendances = [];
  } catch {
    // File doesn't exist yet
  }

  // Collect payment IDs from the deleted socials' payment files
  const deletedPaymentIds = new Set<string>();
  for (const socialId of deletedIds) {
    const paymentsPath = join(DATA_DIR, `${socialId}.json`);
    try {
      const payments = await readJson<Payment[]>(paymentsPath);
      if (Array.isArray(payments)) {
        for (const p of payments) {
          deletedPaymentIds.add(p.id);
        }
      }
    } catch {
      // No payments file
    }
  }

  // Filter out attendances for deleted payments
  const remainingAttendances = attendances.filter(
    (a) => !deletedPaymentIds.has(a.paymentId)
  );
  await writeJson(join(DATA_DIR, 'attendances.json'), remainingAttendances);

  console.log(
    `Cleanup: removed ${deletedIds.size} soft-deleted social(s), ` +
    `${deletedPaymentIds.size} payment(s), ` +
    `${attendances.length - remainingAttendances.length} attendance(s)`
  );
  return deletedIds.size;
}

// Run if executed directly
cleanup().then((count) => {
  console.log(`Done. ${count} soft-deleted social(s) removed.`);
});
