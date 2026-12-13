/**
 * Purge soft-deleted data older than the retention window (see store/purge.ts).
 *   npm run purge              # local data/ (or S3 when USE_S3=true)
 *   npm run purge -- --dry-run # report only
 */
import { purgeDeleted } from '../store/purge.js';

const dryRun = process.argv.includes('--dry-run');
const report = await purgeDeleted({ dryRun });
console.log(JSON.stringify(report, null, 2));
