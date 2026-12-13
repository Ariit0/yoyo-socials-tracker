import {
  deleteSocialFiles,
  readCatalogDrinks,
  readDrinkMenu,
  readStore,
  updateCatalogDrinks,
  updateDrinkMenu,
  updateStore,
} from './index.js';

/** Soft-deleted data is kept this long (restore window), then removed for good. */
export const PURGE_RETENTION_DAYS = 14;

const DAY_MS = 24 * 60 * 60 * 1000;

export interface PurgeOptions {
  now?: Date;
  retentionDays?: number;
  /** Report what would be removed without changing anything. */
  dryRun?: boolean;
}

export interface PurgeReport {
  dryRun: boolean;
  cutoffUTC: string;
  /** Social IDs removed, with their payments, drink menu and drink orders files. */
  socials: string[];
  catalogDrinks: number;
  menuDrinks: number;
  /** Attendance records of purged socials' payments, or of payments deleted before the cutoff. */
  attendances: number;
}

/**
 * Permanently remove data soft-deleted (`deletedUTC`) more than `retentionDays` ago: socials
 * (and their own files), catalog drinks and menu drinks. Also removes attendance records left
 * behind by deleted payments, once they are older than the retention window too (a recent one
 * may belong to a registration still being written).
 *
 * Runs every 14 days on Lambda (EventBridge, `{ "task": "purge" }`) and locally via `npm run purge`.
 * Reads first and only writes when there is something to remove. Cancelled drink orders are
 * order history, not soft-deleted, and are kept.
 */
export async function purgeDeleted({
  now = new Date(),
  retentionDays = PURGE_RETENTION_DAYS,
  dryRun = false,
}: PurgeOptions = {}): Promise<PurgeReport> {
  const cutoff = now.getTime() - retentionDays * DAY_MS;
  // Unparseable timestamps are never treated as expired.
  const expired = (utc: string | null | undefined): boolean => Boolean(utc) && Date.parse(utc ?? '') <= cutoff;

  // ── Socials and attendances ──
  const snapshot = await readStore();
  const purgeSocialIds = new Set(snapshot.socials.filter((s) => expired(s.deletedUTC)).map((s) => s.id));
  // An attendance goes with a purged social's payment, or once old enough if its payment is gone.
  const removableAttendance = (payments: Array<{ id: string; socialId: string }>) => {
    const purged = new Set(payments.filter((p) => purgeSocialIds.has(p.socialId)).map((p) => p.id));
    const live = new Set(payments.filter((p) => !purgeSocialIds.has(p.socialId)).map((p) => p.id));
    return (a: { paymentId: string; updatedUTC: string }) =>
      purged.has(a.paymentId) || (!live.has(a.paymentId) && expired(a.updatedUTC));
  };

  const attendancesToRemove = snapshot.attendances.filter(removableAttendance(snapshot.payments)).length;
  let removedAttendances = attendancesToRemove;

  if (!dryRun && (purgeSocialIds.size > 0 || attendancesToRemove > 0)) {
    removedAttendances = await updateStore((data) => {
      data.socials = data.socials.filter((s) => !purgeSocialIds.has(s.id));
      const removable = removableAttendance(data.payments);
      const before = data.attendances.length;
      data.attendances = data.attendances.filter((a) => !removable(a));
      // Payments of purged socials go with their files below.
      data.payments = data.payments.filter((p) => !purgeSocialIds.has(p.socialId));
      return before - data.attendances.length;
    });
    for (const socialId of purgeSocialIds) await deleteSocialFiles(socialId);
  }

  // ── Catalog drinks ──
  const catalogToRemove = (await readCatalogDrinks()).filter((d) => expired(d.deletedUTC)).length;
  let removedCatalog = catalogToRemove;
  if (!dryRun && catalogToRemove > 0) {
    removedCatalog = await updateCatalogDrinks((drinks) => {
      const before = drinks.length;
      const keep = drinks.filter((d) => !expired(d.deletedUTC));
      drinks.splice(0, drinks.length, ...keep);
      return before - keep.length;
    });
  }

  // ── Menu drinks (socials that remain) ──
  // Orders keep their own copy of the drink's name and price, so they still display.
  let removedMenu = 0;
  for (const social of snapshot.socials) {
    if (purgeSocialIds.has(social.id)) continue;
    const toRemove = (await readDrinkMenu(social.id)).filter((d) => expired(d.deletedUTC)).length;
    if (toRemove === 0) continue;
    if (dryRun) {
      removedMenu += toRemove;
      continue;
    }
    removedMenu += await updateDrinkMenu(social.id, (menu) => {
      const before = menu.length;
      const keep = menu.filter((d) => !expired(d.deletedUTC));
      menu.splice(0, menu.length, ...keep);
      return before - keep.length;
    });
  }

  return {
    dryRun,
    cutoffUTC: new Date(cutoff).toISOString(),
    socials: [...purgeSocialIds],
    catalogDrinks: removedCatalog,
    menuDrinks: removedMenu,
    attendances: removedAttendances,
  };
}
