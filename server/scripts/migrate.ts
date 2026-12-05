import { promises as fs } from 'node:fs';
import path from 'node:path';

const DATA_DIR = path.resolve(__dirname, '../../data');
const OLD_FILE = path.join(DATA_DIR, 'store.json');
const NEW_SOCIALS_FILE = path.join(DATA_DIR, 'socials.json');

interface OldStoreData {
  socials: Array<{ id: string }>;
  payments: Array<{ socialId: string }>;
}

async function migrate(): Promise<void> {
  let oldData: OldStoreData;
  try {
    const raw = await fs.readFile(OLD_FILE, 'utf8');
    oldData = JSON.parse(raw) as OldStoreData;
  } catch (err: unknown) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === 'ENOENT') {
      console.log('No old store.json found — nothing to migrate.');
      return;
    }
    throw err;
  }

  // Write socials list
  await fs.writeFile(NEW_SOCIALS_FILE, JSON.stringify(oldData.socials, null, 2), 'utf8');
  console.log(`Wrote ${oldData.socials.length} socials to socials.json`);

  // Write one file per social
  for (const social of oldData.socials) {
    const socialPayments = oldData.payments.filter((p) => p.socialId === social.id);
    const paymentFile = path.join(DATA_DIR, `${social.id}.json`);
    await fs.writeFile(paymentFile, JSON.stringify(socialPayments, null, 2), 'utf8');
    console.log(`Wrote ${socialPayments.length} payments for ${social.id} to ${social.id}.json`);
  }

  // Back up old file
  const backupFile = OLD_FILE + '.migrated';
  await fs.rename(OLD_FILE, backupFile);
  console.log(`Backed up old store.json → store.json.migrated`);
  console.log('Migration complete!');
}

migrate().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
