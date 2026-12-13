import { v4 as uuidv4 } from 'uuid';
import type { CatalogDrink, SocialDrink } from '../types.js';

/** A social's menu entry copied from a catalog drink (name and price are snapshots). */
export function menuDrinkFromCatalog(source: CatalogDrink, socialId: string, now: string): SocialDrink {
  return {
    id: uuidv4(),
    socialId,
    catalogDrinkId: source.id,
    name: source.name,
    priceMinor: source.priceMinor,
    currency: source.currency,
    kind: source.kind,
    createdUTC: now,
    updatedUTC: now,
  };
}

/**
 * The catalog drinks marked as defaults, for a social priced in `currency`. Drinks priced in
 * another currency are left out (a menu is always in the social's currency).
 */
export function defaultCatalogDrinks(catalog: CatalogDrink[], currency: string): CatalogDrink[] {
  return catalog.filter((d) => !d.deletedUTC && d.isDefault === true && d.currency === currency);
}
