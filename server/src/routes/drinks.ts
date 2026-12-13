import { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { v4 as uuidv4 } from 'uuid';
import {
  readStore,
  readCatalogDrinks,
  updateCatalogDrinks,
  readDrinkMenu,
  updateDrinkMenu,
  readDrinkOrders,
  updateDrinkOrders,
} from '../store/index.js';
import { CatalogDrink, DrinkKind, DrinkOrderStatus, SocialDrink } from '../types.js';
import { verifyAuth } from './auth.js';

// ─── Request bodies ───

interface CreateCatalogDrinkBody {
  name: string;
  priceCents: number;
  kind?: DrinkKind;
}

/** Shared by catalog and menu PATCH. `deletedUTC` (any string) soft-deletes; `null` restores. */
interface UpdateDrinkBody {
  name?: string;
  priceCents?: number;
  kind?: DrinkKind;
  deletedUTC?: string | null;
}

/** Either `catalogDrinkId` (copies name/price/kind from the catalog) or a custom `name` + `priceCents`. */
interface CreateMenuDrinkBody {
  catalogDrinkId?: string;
  name?: string;
  priceCents?: number;
  kind?: DrinkKind;
}

interface CopyMenuBody {
  fromSocialId: string;
  replace?: boolean; // overwrite a non-empty target menu
}

interface UpdateOrderStatusBody {
  status: DrinkOrderStatus;
}

type SocialParams = { Params: { socialId: string } };

// ─── Validation helpers ───

const DRINK_KINDS: readonly DrinkKind[] = ['drink', 'topping'];
const ORDER_STATUSES = Object.values(DrinkOrderStatus) as readonly DrinkOrderStatus[];

function isValidPrice(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function isValidKind(value: unknown): value is DrinkKind {
  return DRINK_KINDS.includes(value as DrinkKind);
}

/** Returns an error message, or null if the update body is valid. */
function validateDrinkUpdate(body: UpdateDrinkBody): string | null {
  if (body.name !== undefined && (typeof body.name !== 'string' || !body.name.trim())) {
    return 'name must be a non-empty string';
  }
  if (body.priceCents !== undefined && !isValidPrice(body.priceCents)) {
    return 'priceCents must be a non-negative integer';
  }
  if (body.kind !== undefined && !isValidKind(body.kind)) {
    return "kind must be 'drink' or 'topping'";
  }
  return null;
}

/**
 * Apply an UpdateDrinkBody to a catalog or menu drink in place.
 * Soft-delete uses server time regardless of the value sent (see BACKEND_STANDARDS.md).
 */
function applyDrinkUpdate(drink: CatalogDrink | SocialDrink, body: UpdateDrinkBody): void {
  const now = new Date().toISOString();
  if (body.name !== undefined) drink.name = body.name.trim();
  if (body.priceCents !== undefined) drink.priceCents = body.priceCents;
  if (body.kind !== undefined) drink.kind = body.kind;
  if ('deletedUTC' in body) drink.deletedUTC = body.deletedUTC === null ? null : now;
  drink.updatedUTC = now;
}

/** True if the social exists and is not soft-deleted. */
async function socialExists(socialId: string): Promise<boolean> {
  const store = await readStore();
  return store.socials.some((s) => s.id === socialId && !s.deletedUTC);
}

export default async function drinksPlugin(f: FastifyInstance) {
  const requireAuth = async (request: FastifyRequest, reply: FastifyReply) => {
    if (!verifyAuth(request)) {
      return reply.code(401).send({ error: 'Authentication required' });
    }
  };

  /** preHandler: 404 if :socialId is missing or soft-deleted. */
  const requireSocial = async (request: FastifyRequest, reply: FastifyReply) => {
    const { socialId } = request.params as SocialParams['Params'];
    if (!(await socialExists(socialId))) {
      return reply.code(404).send({ error: 'Social not found' });
    }
  };

  const organiser = { preHandler: [requireAuth] };
  const organiserSocial = { preHandler: [requireAuth, requireSocial] };

  // ─── Catalog (organiser) ───

  f.get('/catalog', organiser, async () => {
    const drinks = await readCatalogDrinks();
    return drinks.filter((d) => !d.deletedUTC);
  });

  f.post<{ Body: CreateCatalogDrinkBody }>('/catalog', organiser, async (request, reply) => {
    const { name, priceCents, kind } = request.body ?? {};
    if (typeof name !== 'string' || !name.trim()) {
      return reply.code(400).send({ error: 'name is required' });
    }
    if (!isValidPrice(priceCents)) {
      return reply.code(400).send({ error: 'priceCents must be a non-negative integer' });
    }
    if (kind !== undefined && !isValidKind(kind)) {
      return reply.code(400).send({ error: "kind must be 'drink' or 'topping'" });
    }

    const now = new Date().toISOString();
    const drink: CatalogDrink = {
      id: uuidv4(),
      name: name.trim(),
      priceCents,
      kind: kind ?? 'drink',
      createdUTC: now,
      updatedUTC: now,
    };

    await updateCatalogDrinks((drinks) => {
      drinks.push(drink);
    });
    return reply.code(201).send(drink);
  });

  f.patch<{ Params: { id: string }; Body: UpdateDrinkBody }>(
    '/catalog/:id',
    organiser,
    async (request, reply) => {
      const body = request.body ?? {};
      const error = validateDrinkUpdate(body);
      if (error) return reply.code(400).send({ error });

      const updated = await updateCatalogDrinks((drinks) => {
        const drink = drinks.find((d) => d.id === request.params.id);
        // Deleted drinks can only be restored, not edited.
        if (!drink || (drink.deletedUTC && body.deletedUTC !== null)) return null;
        applyDrinkUpdate(drink, body);
        return drink;
      });

      if (!updated) return reply.code(404).send({ error: 'Catalog drink not found' });
      return reply.send(updated);
    }
  );

  // ─── Social menu (organiser) ───

  f.get<SocialParams>('/socials/:socialId/menu', organiserSocial, async (request) => {
    const menu = await readDrinkMenu(request.params.socialId);
    return menu.filter((d) => !d.deletedUTC);
  });

  f.post<SocialParams & { Body: CreateMenuDrinkBody }>(
    '/socials/:socialId/menu',
    organiserSocial,
    async (request, reply) => {
      const { socialId } = request.params;
      const body = request.body ?? {};
      const now = new Date().toISOString();

      let fields: Pick<SocialDrink, 'catalogDrinkId' | 'name' | 'priceCents' | 'kind'>;
      if (body.catalogDrinkId) {
        const catalog = await readCatalogDrinks();
        const source = catalog.find((d) => d.id === body.catalogDrinkId && !d.deletedUTC);
        if (!source) return reply.code(404).send({ error: 'Catalog drink not found' });
        fields = { catalogDrinkId: source.id, name: source.name, priceCents: source.priceCents, kind: source.kind };
      } else {
        if (typeof body.name !== 'string' || !body.name.trim()) {
          return reply.code(400).send({ error: 'name is required for a custom drink' });
        }
        if (!isValidPrice(body.priceCents)) {
          return reply.code(400).send({ error: 'priceCents must be a non-negative integer' });
        }
        if (body.kind !== undefined && !isValidKind(body.kind)) {
          return reply.code(400).send({ error: "kind must be 'drink' or 'topping'" });
        }
        fields = { catalogDrinkId: null, name: body.name.trim(), priceCents: body.priceCents, kind: body.kind ?? 'drink' };
      }

      const drink: SocialDrink = { id: uuidv4(), socialId, ...fields, createdUTC: now, updatedUTC: now };
      await updateDrinkMenu(socialId, (menu) => {
        menu.push(drink);
      });
      return reply.code(201).send(drink);
    }
  );

  f.patch<{ Params: { socialId: string; drinkId: string }; Body: UpdateDrinkBody }>(
    '/socials/:socialId/menu/:drinkId',
    organiserSocial,
    async (request, reply) => {
      const { socialId, drinkId } = request.params;
      const body = request.body ?? {};
      const error = validateDrinkUpdate(body);
      if (error) return reply.code(400).send({ error });

      const updated = await updateDrinkMenu(socialId, (menu) => {
        const drink = menu.find((d) => d.id === drinkId);
        if (!drink || (drink.deletedUTC && body.deletedUTC !== null)) return null;
        applyDrinkUpdate(drink, body);
        return drink;
      });

      if (!updated) return reply.code(404).send({ error: 'Menu drink not found' });
      return reply.send(updated);
    }
  );

  /** Copy the non-deleted menu of another social onto this one (new IDs, same price snapshots). */
  f.post<SocialParams & { Body: CopyMenuBody }>(
    '/socials/:socialId/menu/copy',
    organiserSocial,
    async (request, reply) => {
      const { socialId } = request.params;
      const { fromSocialId, replace = false } = request.body ?? ({} as CopyMenuBody);

      if (typeof fromSocialId !== 'string' || !fromSocialId) {
        return reply.code(400).send({ error: 'fromSocialId is required' });
      }
      if (fromSocialId === socialId) {
        return reply.code(400).send({ error: 'Cannot copy a menu onto itself' });
      }
      if (!(await socialExists(fromSocialId))) {
        return reply.code(404).send({ error: 'Source social not found' });
      }

      const source = (await readDrinkMenu(fromSocialId)).filter((d) => !d.deletedUTC);
      const now = new Date().toISOString();

      const result = await updateDrinkMenu(socialId, (menu) => {
        const live = menu.filter((d) => !d.deletedUTC);
        if (live.length > 0 && !replace) return null;
        // Replacing soft-deletes the current items rather than removing them.
        for (const d of live) {
          d.deletedUTC = now;
          d.updatedUTC = now;
        }
        const copies: SocialDrink[] = source.map((d) => ({
          id: uuidv4(),
          socialId,
          catalogDrinkId: d.catalogDrinkId,
          name: d.name,
          priceCents: d.priceCents,
          kind: d.kind,
          createdUTC: now,
          updatedUTC: now,
        }));
        menu.push(...copies);
        return copies;
      });

      if (!result) {
        return reply.code(409).send({ error: 'Menu is not empty; pass replace: true to overwrite it' });
      }
      return reply.code(201).send(result);
    }
  );

  // ─── Orders (organiser) ───

  f.get<SocialParams>('/socials/:socialId/orders', organiserSocial, async (request) => {
    return readDrinkOrders(request.params.socialId);
  });

  f.patch<{ Params: { socialId: string; orderId: string }; Body: UpdateOrderStatusBody }>(
    '/socials/:socialId/orders/:orderId',
    organiserSocial,
    async (request, reply) => {
      const { socialId, orderId } = request.params;
      const { status } = request.body ?? ({} as UpdateOrderStatusBody);
      if (!ORDER_STATUSES.includes(status)) {
        return reply.code(400).send({ error: `status must be one of: ${ORDER_STATUSES.join(', ')}` });
      }

      // TODO(step 4): enforce allowed status transitions.
      const updated = await updateDrinkOrders(socialId, (orders) => {
        const order = orders.find((o) => o.id === orderId);
        if (!order) return null;
        order.status = status;
        order.updatedUTC = new Date().toISOString();
        return order;
      });

      if (!updated) return reply.code(404).send({ error: 'Order not found' });
      return reply.send(updated);
    }
  );

  // ─── Public ───

  f.get<SocialParams>(
    '/public/:socialId/menu',
    { preHandler: requireSocial },
    async (request) => {
      const menu = await readDrinkMenu(request.params.socialId);
      return menu.filter((d) => !d.deletedUTC);
    }
  );

  // POST /public/:socialId/orders — added in step 3 (attendee validation against payments).
}
