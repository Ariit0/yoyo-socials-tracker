/**
 * Add the standard drink catalog (store/seed-drinks.ts) to the catalog; existing names are kept.
 *   npm run seed:drinks   # local data/ (or S3 when USE_S3=true)
 */
import { seedDrinkCatalog } from '../store/seed-drinks.js';

console.log(JSON.stringify(await seedDrinkCatalog(), null, 2));
