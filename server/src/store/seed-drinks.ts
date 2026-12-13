import { v4 as uuidv4 } from 'uuid';
import type { CatalogDrink, DrinkKind } from '../types.js';
import { updateCatalogDrinks } from './index.js';

interface DefaultDrink {
  kind: DrinkKind;
  name: string;
  priceMinor: number; // AUD cents
}

/** The standard drink catalog: drinks and toppings (add-ons, never ordered alone). */
export const DEFAULT_DRINK_CATALOG: readonly DefaultDrink[] = [
  { kind: 'drink', name: 'Traditional Milk Tea', priceMinor: 450 },
  { kind: 'drink', name: 'Taro Latte', priceMinor: 450 },
  { kind: 'drink', name: 'Lemon yoghurt', priceMinor: 450 },
  { kind: 'drink', name: 'Wintermelon Tea', priceMinor: 450 },
  { kind: 'drink', name: 'Strawberry yoghurt', priceMinor: 450 },
  { kind: 'drink', name: 'Lemon Wintermelon', priceMinor: 450 },
  { kind: 'drink', name: 'Lemon Iced Tea', priceMinor: 450 },
  { kind: 'drink', name: 'Lychee Iced Tea', priceMinor: 450 },
  { kind: 'drink', name: 'Peach iced tea', priceMinor: 450 },
  { kind: 'drink', name: 'Crème Brûlée Milk Tea', priceMinor: 500 },
  { kind: 'drink', name: 'Crème Brûlée Strawberry Latte', priceMinor: 500 },
  { kind: 'drink', name: 'Crème Brûlée Matcha Latte', priceMinor: 500 },
  { kind: 'drink', name: 'Crème Brûlée Chocolate Latte', priceMinor: 500 },
  { kind: 'drink', name: 'Matcha Latte', priceMinor: 500 },
  { kind: 'drink', name: 'Cold Brew', priceMinor: 450 },
  { kind: 'drink', name: 'Chocolate Latte', priceMinor: 450 },
  { kind: 'drink', name: 'Brown Sugar Fresh Milk', priceMinor: 450 },
  { kind: 'drink', name: 'Brown Sugar Milk Tea', priceMinor: 450 },
  { kind: 'drink', name: 'Strawberry Choco Latte', priceMinor: 450 },
  { kind: 'topping', name: 'Protein scoop', priceMinor: 50 },
  { kind: 'topping', name: 'Pearls', priceMinor: 0 },
  { kind: 'topping', name: 'Lychee Jelly', priceMinor: 0 },
  { kind: 'topping', name: 'Rainbow Jelly', priceMinor: 0 },
  { kind: 'topping', name: 'Monkfruit Sweetener (applies to some)', priceMinor: 0 },
  { kind: 'topping', name: 'Oat Milk', priceMinor: 0 },
  { kind: 'topping', name: 'Soy Milk', priceMinor: 0 },
  { kind: 'topping', name: 'Almond Milk', priceMinor: 0 },
];

export interface SeedReport {
  added: string[];
  /** Already in the catalog (same name, case-insensitive, not deleted): left as they are. */
  skipped: string[];
  /** Existing drinks with no default setting yet, now marked as defaults. */
  markedDefault: string[];
}

const key = (name: string): string => name.trim().toLocaleLowerCase();

/**
 * Add each default drink that isn't already in the catalog, marked `isDefault` (put on new
 * socials' menus when they are created with "Add default drinks"). Idempotent: existing drinks
 * (matched by name, ignoring case) keep their price and edits; one that has never had a default
 * setting is marked as a default. A soft-deleted drink of the
 * same name doesn't count, so deleting one and re-seeding brings it back.
 * Runs locally via `npm run seed:drinks` and on Lambda via `{ "task": "seed-drinks" }`.
 */
export function seedDrinkCatalog(now: Date = new Date()): Promise<SeedReport> {
  return updateCatalogDrinks((drinks) => {
    const live = new Map(drinks.filter((d) => !d.deletedUTC).map((d) => [key(d.name), d]));
    const report: SeedReport = { added: [], skipped: [], markedDefault: [] };
    const utc = now.toISOString();
    for (const d of DEFAULT_DRINK_CATALOG) {
      const match = live.get(key(d.name));
      if (match) {
        if (match.isDefault === undefined) {
          match.isDefault = true;
          match.updatedUTC = utc;
          report.markedDefault.push(match.name);
        } else {
          report.skipped.push(d.name);
        }
        continue;
      }
      const drink: CatalogDrink = {
        id: uuidv4(),
        name: d.name,
        priceMinor: d.priceMinor,
        currency: 'AUD',
        kind: d.kind,
        isDefault: true,
        createdUTC: utc,
        updatedUTC: utc,
      };
      drinks.push(drink);
      live.set(key(d.name), drink);
      report.added.push(d.name);
    }
    return report;
  });
}
