import { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { v4 as uuidv4 } from 'uuid';
import {
  readStore,
  readPayments,
  readCatalogDrinks,
  updateCatalogDrinks,
  readDrinkMenu,
  updateDrinkMenu,
  readDrinkOrders,
  updateDrinkOrders,
} from '../store/index.js';
import { CatalogDrink, DrinkKind, DrinkOrder, DrinkOrderStatus, OrderTopping, Social, SocialDrink } from '../types.js';
import { DEFAULT_CURRENCY, isCurrencyCode, isValidMinorAmount, socialCurrency } from '../utils/currency.js';
import { getTodayInTimezone } from '../utils/date.js';
import {
  canOrganiserTransition,
  canPlayerCancel,
  isOpenStatus,
  summariseDrinkActivity,
  type DrinkActivitySummary,
  INITIAL_ORDER_STATUSES,
  isInitialOrderStatus,
  isOrderStatus,
  ORDER_STATUSES,
} from '../utils/drinkOrderStatus.js';
import { requireDrinksAccess } from './auth.js';
import { findTokenGroup } from '../utils/registrationToken.js';
import { menuDrinkFromCatalog } from '../utils/drinkMenu.js';

// ─── Request bodies ───

interface CreateCatalogDrinkBody {
  name: string;
  priceMinor: number; // integer minor units of `currency`
  currency?: string; // ISO 4217; defaults to AUD
  kind?: DrinkKind;
  isDefault?: boolean; // put on new socials' menus (addDefaultDrinks)
}

/** Shared by catalog and menu PATCH. `deletedUTC` (any string) soft-deletes; `null` restores. */
interface UpdateDrinkBody {
  name?: string;
  priceMinor?: number;
  kind?: DrinkKind;
  deletedUTC?: string | null;
}

/** Catalog drinks may also change currency; menu drinks always use the social's. */
interface UpdateCatalogDrinkBody extends UpdateDrinkBody {
  currency?: string;
  isDefault?: boolean;
}

/**
 * Either `catalogDrinkId` (copies name/price/kind from the catalog; its currency must match the
 * social's) or a custom `name` + `priceMinor`, priced in the social's currency.
 */
interface CreateMenuDrinkBody {
  catalogDrinkId?: string;
  name?: string;
  priceMinor?: number;
  kind?: DrinkKind;
}

interface CopyMenuBody {
  fromSocialId: string;
  replace?: boolean; // overwrite a non-empty target menu
}

interface UpdateOrderStatusBody {
  status: DrinkOrderStatus;
}

interface UpdateOrderPreparedBody {
  prepared: boolean;
}

interface PlaceOrderBody {
  attendeeId: string; // Payment.id of a registered (non-waitlisted) attendee in the caller's token group
  drinkId: string; // SocialDrink.id of a kind 'drink' item
  toppingIds?: string[]; // SocialDrink.ids of kind 'topping' items, each added once per drink
  qty: number;
  status: DrinkOrderStatus; // payment mode: 'tab' (card) or 'unpaid' (in person)
  note?: string;
}

interface CancelOrderBody {
  status: DrinkOrderStatus; // only 'cancelled' is accepted; the order must belong to the caller's token group
}

type SocialParams = { Params: { socialId: string } };

// ─── Validation helpers ───

const DRINK_KINDS: readonly DrinkKind[] = ['drink', 'topping'];
const MAX_NOTE_LENGTH = 200;
const MAX_TOPPINGS = 10;

function isValidKind(value: unknown): value is DrinkKind {
  return DRINK_KINDS.some((kind) => kind === value);
}

/** Returns an error message, or null if the update body is valid. */
function validateDrinkUpdate(body: UpdateDrinkBody): string | null {
  if (body.name !== undefined && (typeof body.name !== 'string' || !body.name.trim())) {
    return 'name must be a non-empty string';
  }
  if (body.priceMinor !== undefined && !isValidMinorAmount(body.priceMinor)) {
    return 'priceMinor must be a non-negative integer';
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
  if (body.priceMinor !== undefined) drink.priceMinor = body.priceMinor;
  if (body.kind !== undefined) drink.kind = body.kind;
  if ('deletedUTC' in body) drink.deletedUTC = body.deletedUTC === null ? null : now;
  drink.updatedUTC = now;
}

/** The social if it exists and is not soft-deleted, otherwise null. */
async function findSocial(socialId: string): Promise<Social | null> {
  const store = await readStore();
  return store.socials.find((s) => s.id === socialId && !s.deletedUTC) ?? null;
}

async function socialExists(socialId: string): Promise<boolean> {
  return (await findSocial(socialId)) !== null;
}

/** A social as the drinks pages see it (GET /drinks/socials). */
interface DrinkSocial {
  id: string;
  name: string;
  date: string;
  currency: string;
  drinks: DrinkActivitySummary;
}

export default async function drinksPlugin(f: FastifyInstance) {
  /** preHandler: 404 if :socialId is missing or soft-deleted. */
  const requireSocial = async (request: FastifyRequest<SocialParams>, reply: FastifyReply) => {
    if (!(await socialExists(request.params.socialId))) {
      return reply.code(404).send({ error: 'Social not found' });
    }
  };

  // Organiser routes: the admin login or the drinks-only login.
  const organiser = { preHandler: [requireDrinksAccess] };
  const organiserSocial = { preHandler: [requireDrinksAccess, requireSocial] };

  // ─── Socials (organiser) ───

  /**
   * The socials the drinks pages need: identity, date and currency only. The drinks-only login
   * can't read GET /socials (attendees, amounts and debts), so the drinks UI uses this instead.
   */
  f.get('/socials', organiser, async (): Promise<DrinkSocial[]> => {
    const store = await readStore();
    return Promise.all(
      store.socials
        .filter((s) => !s.deletedUTC)
        .map(async (s) => {
          const [menu, orders] = await Promise.all([readDrinkMenu(s.id), readDrinkOrders(s.id)]);
          return {
            id: s.id,
            name: s.name,
            date: s.date,
            currency: socialCurrency(s),
            drinks: summariseDrinkActivity(menu, orders),
          };
        })
    );
  });

  // ─── Catalog (organiser) ───

  f.get('/catalog', organiser, async () => {
    const drinks = await readCatalogDrinks();
    return drinks.filter((d) => !d.deletedUTC);
  });

  f.post<{ Body: CreateCatalogDrinkBody }>('/catalog', organiser, async (request, reply) => {
    const { name, priceMinor, currency, kind, isDefault } = request.body ?? {};
    if (typeof name !== 'string' || !name.trim()) {
      return reply.code(400).send({ error: 'name is required' });
    }
    if (!isValidMinorAmount(priceMinor)) {
      return reply.code(400).send({ error: 'priceMinor must be a non-negative integer' });
    }
    if (currency !== undefined && !isCurrencyCode(currency)) {
      return reply.code(400).send({ error: 'currency must be an ISO 4217 code, e.g. AUD' });
    }
    if (kind !== undefined && !isValidKind(kind)) {
      return reply.code(400).send({ error: "kind must be 'drink' or 'topping'" });
    }
    if (isDefault !== undefined && typeof isDefault !== 'boolean') {
      return reply.code(400).send({ error: 'isDefault must be a boolean' });
    }

    const now = new Date().toISOString();
    const drink: CatalogDrink = {
      id: uuidv4(),
      name: name.trim(),
      priceMinor,
      currency: currency ?? DEFAULT_CURRENCY,
      kind: kind ?? 'drink',
      ...(isDefault ? { isDefault: true } : {}),
      createdUTC: now,
      updatedUTC: now,
    };

    await updateCatalogDrinks((drinks) => {
      drinks.push(drink);
    });
    return reply.code(201).send(drink);
  });

  f.patch<{ Params: { id: string }; Body: UpdateCatalogDrinkBody }>(
    '/catalog/:id',
    organiser,
    async (request, reply) => {
      const body = request.body ?? {};
      const error = validateDrinkUpdate(body);
      if (error) return reply.code(400).send({ error });
      if (body.currency !== undefined && !isCurrencyCode(body.currency)) {
        return reply.code(400).send({ error: 'currency must be an ISO 4217 code, e.g. AUD' });
      }
      if (body.isDefault !== undefined && typeof body.isDefault !== 'boolean') {
        return reply.code(400).send({ error: 'isDefault must be a boolean' });
      }

      const updated = await updateCatalogDrinks((drinks) => {
        const drink = drinks.find((d) => d.id === request.params.id);
        // Deleted drinks can only be restored, not edited.
        if (!drink || (drink.deletedUTC && body.deletedUTC !== null)) return null;
        applyDrinkUpdate(drink, body);
        if (body.currency !== undefined) drink.currency = body.currency;
        if (body.isDefault !== undefined) drink.isDefault = body.isDefault;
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
      const social = await findSocial(socialId);
      if (!social) return reply.code(404).send({ error: 'Social not found' });
      const currency = socialCurrency(social);

      let drink: SocialDrink;
      if (body.catalogDrinkId) {
        const catalog = await readCatalogDrinks();
        const source = catalog.find((d) => d.id === body.catalogDrinkId && !d.deletedUTC);
        if (!source) return reply.code(404).send({ error: 'Catalog drink not found' });
        if (source.currency !== currency) {
          return reply.code(409).send({
            error: `Catalog drink is priced in ${source.currency} but this social uses ${currency}`,
          });
        }
        drink = menuDrinkFromCatalog(source, socialId, now);
      } else {
        if (typeof body.name !== 'string' || !body.name.trim()) {
          return reply.code(400).send({ error: 'name is required for a custom drink' });
        }
        if (!isValidMinorAmount(body.priceMinor)) {
          return reply.code(400).send({ error: 'priceMinor must be a non-negative integer' });
        }
        if (body.kind !== undefined && !isValidKind(body.kind)) {
          return reply.code(400).send({ error: "kind must be 'drink' or 'topping'" });
        }
        drink = {
          id: uuidv4(),
          socialId,
          catalogDrinkId: null,
          name: body.name.trim(),
          priceMinor: body.priceMinor,
          currency,
          kind: body.kind ?? 'drink',
          createdUTC: now,
          updatedUTC: now,
        };
      }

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
      const body: Partial<CopyMenuBody> = request.body ?? {};
      const { fromSocialId, replace = false } = body;

      if (typeof fromSocialId !== 'string' || !fromSocialId) {
        return reply.code(400).send({ error: 'fromSocialId is required' });
      }
      if (fromSocialId === socialId) {
        return reply.code(400).send({ error: 'Cannot copy a menu onto itself' });
      }
      const [target, sourceSocial] = await Promise.all([findSocial(socialId), findSocial(fromSocialId)]);
      if (!target) return reply.code(404).send({ error: 'Social not found' });
      if (!sourceSocial) return reply.code(404).send({ error: 'Source social not found' });
      if (socialCurrency(sourceSocial) !== socialCurrency(target)) {
        return reply.code(409).send({
          error: `Source social uses ${socialCurrency(sourceSocial)} but this social uses ${socialCurrency(target)}`,
        });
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
          priceMinor: d.priceMinor,
          currency: d.currency,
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
      const body: Partial<UpdateOrderStatusBody> = request.body ?? {};
      const { status } = body;
      if (!isOrderStatus(status)) {
        return reply.code(400).send({ error: `status must be one of: ${ORDER_STATUSES.join(', ')}` });
      }

      const outcome = await updateDrinkOrders(socialId, (orders) => {
        const order = orders.find((o) => o.id === orderId);
        if (!order) return { kind: 'missing' as const };
        if (!canOrganiserTransition(order.status, status)) {
          return { kind: 'invalid' as const, from: order.status };
        }
        // Remember the payment mode when marking paid, so un-marking can restore it.
        if (status === DrinkOrderStatus.paid && isOpenStatus(order.status)) order.paidFrom = order.status;
        if (order.status === DrinkOrderStatus.paid && isOpenStatus(status)) delete order.paidFrom;
        order.status = status;
        order.updatedUTC = new Date().toISOString();
        return { kind: 'ok' as const, order };
      });

      if (outcome.kind === 'missing') return reply.code(404).send({ error: 'Order not found' });
      if (outcome.kind === 'invalid') {
        return reply.code(409).send({ error: `Cannot change an order from ${outcome.from} to ${status}` });
      }
      return reply.send(outcome.order);
    }
  );

  // ─── Public ───

  /**
   * Prep queue: tick a drink off as made (or untick it). Separate from payment status. Only
   * live orders (tab / unpaid / paid) can be prepared; cancelled and refunded ones are 409.
   */
  f.patch<{ Params: { socialId: string; orderId: string }; Body: UpdateOrderPreparedBody }>(
    '/socials/:socialId/orders/:orderId/prepared',
    organiserSocial,
    async (request, reply) => {
      const { socialId, orderId } = request.params;
      const body: Partial<UpdateOrderPreparedBody> = request.body ?? {};
      if (typeof body.prepared !== 'boolean') {
        return reply.code(400).send({ error: 'prepared must be true or false' });
      }
      const prepared = body.prepared;

      const outcome = await updateDrinkOrders(socialId, (orders) => {
        const order = orders.find((o) => o.id === orderId);
        if (!order) return { kind: 'missing' as const };
        if (order.status === DrinkOrderStatus.cancelled || order.status === DrinkOrderStatus.refunded) {
          return { kind: 'invalid' as const, from: order.status };
        }
        const now = new Date().toISOString();
        // Ticking an already-ticked drink keeps its original time.
        order.preparedUTC = prepared ? order.preparedUTC ?? now : null;
        order.updatedUTC = now;
        return { kind: 'ok' as const, order };
      });

      if (outcome.kind === 'missing') return reply.code(404).send({ error: 'Order not found' });
      if (outcome.kind === 'invalid') {
        return reply.code(409).send({ error: `A ${outcome.from} order can't be prepared` });
      }
      return reply.send(outcome.order);
    }
  );

  f.get<SocialParams>(
    '/public/:socialId/menu',
    { preHandler: requireSocial },
    async (request) => {
      const menu = await readDrinkMenu(request.params.socialId);
      return menu.filter((d) => !d.deletedUTC);
    }
  );

  /** Orders for everyone in the caller's registration group (X-Registration-Token). */
  f.get<SocialParams>(
    '/public/:socialId/orders',
    { preHandler: requireSocial },
    async (request, reply) => {
      const { socialId } = request.params;
      const group = findTokenGroup(await readPayments(socialId), request);
      if (group.length === 0) return reply.code(403).send({ error: 'Invalid registration token' });
      const groupIds = new Set(group.map((p) => p.id));
      const orders = await readDrinkOrders(socialId);
      return orders.filter((o) => groupIds.has(o.attendeeId));
    }
  );

  /**
   * Place an order. The attendee must be a registered (non-waitlisted) payment on this
   * social, and ordering closes once the social's date has passed (same cutoff as registration).
   */
  f.post<SocialParams & { Body: PlaceOrderBody }>('/public/:socialId/orders', async (request, reply) => {
    const { socialId } = request.params;
    const body: Partial<PlaceOrderBody> = request.body ?? {};
    const { attendeeId, drinkId, qty, status, note, toppingIds = [] } = body;

    if (typeof attendeeId !== 'string' || !attendeeId) {
      return reply.code(400).send({ error: 'attendeeId is required' });
    }
    if (typeof drinkId !== 'string' || !drinkId) {
      return reply.code(400).send({ error: 'drinkId is required' });
    }
    if (typeof qty !== 'number' || !Number.isInteger(qty) || qty < 1) {
      return reply.code(400).send({ error: 'qty must be a positive integer' });
    }
    if (!isInitialOrderStatus(status)) {
      return reply.code(400).send({ error: `status must be one of: ${INITIAL_ORDER_STATUSES.join(', ')}` });
    }
    if (note !== undefined && (typeof note !== 'string' || note.length > MAX_NOTE_LENGTH)) {
      return reply.code(400).send({ error: `note must be a string of at most ${MAX_NOTE_LENGTH} characters` });
    }
    if (
      !Array.isArray(toppingIds) ||
      toppingIds.length > MAX_TOPPINGS ||
      !toppingIds.every((id) => typeof id === 'string' && id) ||
      new Set(toppingIds).size !== toppingIds.length
    ) {
      return reply.code(400).send({ error: `toppingIds must be up to ${MAX_TOPPINGS} distinct topping IDs` });
    }

    const social = await findSocial(socialId);
    if (!social) return reply.code(404).send({ error: 'Social not found' });
    if (social.date < getTodayInTimezone(social.timezone)) {
      return reply.code(403).send({
        error: `Drink ordering is closed for this session. The event date (${social.date}) has passed.`,
      });
    }

    const payments = await readPayments(socialId);
    const group = findTokenGroup(payments, request);
    if (group.length === 0) return reply.code(403).send({ error: 'Invalid registration token' });
    const attendee = payments.find((p) => p.id === attendeeId);
    if (!attendee) return reply.code(404).send({ error: 'Attendee not found' });
    // Only order for people in your own registration group — never on someone else's tab.
    if (!group.some((p) => p.id === attendee.id)) return reply.code(403).send({ error: 'Invalid registration token' });
    if (attendee.waitlistPosition != null) {
      return reply.code(403).send({ error: 'Waitlisted attendees cannot order drinks' });
    }

    const liveMenu = (await readDrinkMenu(socialId)).filter((d) => !d.deletedUTC);
    const drink = liveMenu.find((d) => d.id === drinkId);
    if (!drink) return reply.code(404).send({ error: 'Drink not found' });
    if (drink.kind !== 'drink') {
      return reply.code(400).send({ error: 'Toppings are add-ons: order a drink and add toppings to it' });
    }
    const toppings: OrderTopping[] = [];
    for (const id of toppingIds) {
      const topping = liveMenu.find((d) => d.id === id);
      if (!topping || topping.kind !== 'topping') {
        return reply.code(400).send({ error: 'Each toppingId must be a topping on this menu' });
      }
      toppings.push({ drinkId: topping.id, name: topping.name, unitPriceMinor: topping.priceMinor });
    }

    const now = new Date().toISOString();
    const trimmedNote = note?.trim();
    const order: DrinkOrder = {
      id: uuidv4(),
      socialId,
      attendeeId: attendee.id,
      attendeeName: attendee.participantName, // from the server, never the client
      drinkId: drink.id,
      drinkName: drink.name,
      toppings,
      qty,
      unitPriceMinor: drink.priceMinor,
      currency: drink.currency,
      status,
      ...(trimmedNote ? { note: trimmedNote } : {}),
      createdUTC: now,
      updatedUTC: now,
    };

    await updateDrinkOrders(socialId, (orders) => {
      orders.push(order);
    });
    return reply.code(201).send(order);
  });

  /** A player cancels their own open order, before the social's date has passed. */
  f.patch<{ Params: { socialId: string; orderId: string }; Body: CancelOrderBody }>(
    '/public/:socialId/orders/:orderId',
    async (request, reply) => {
      const { socialId, orderId } = request.params;
      const body: Partial<CancelOrderBody> = request.body ?? {};
      const { status } = body;
      if (status !== DrinkOrderStatus.cancelled) {
        return reply.code(400).send({ error: "status must be 'cancelled'" });
      }

      const social = await findSocial(socialId);
      if (!social) return reply.code(404).send({ error: 'Social not found' });
      if (social.date < getTodayInTimezone(social.timezone)) {
        return reply.code(403).send({
          error: `Drink ordering is closed for this session. The event date (${social.date}) has passed.`,
        });
      }

      const group = findTokenGroup(await readPayments(socialId), request);
      if (group.length === 0) return reply.code(403).send({ error: 'Invalid registration token' });
      const groupIds = new Set(group.map((p) => p.id));

      const outcome = await updateDrinkOrders(socialId, (orders) => {
        // An order outside the caller's group is reported as missing, not forbidden.
        const order = orders.find((o) => o.id === orderId && groupIds.has(o.attendeeId));
        if (!order) return { kind: 'missing' as const };
        if (!canPlayerCancel(order.status)) return { kind: 'invalid' as const, from: order.status };
        // Once made, only the organiser can cancel it.
        if (order.preparedUTC) return { kind: 'prepared' as const };
        order.status = DrinkOrderStatus.cancelled;
        order.updatedUTC = new Date().toISOString();
        return { kind: 'ok' as const, order };
      });

      if (outcome.kind === 'missing') return reply.code(404).send({ error: 'Order not found' });
      if (outcome.kind === 'invalid') {
        return reply.code(409).send({ error: `A ${outcome.from} order can no longer be cancelled` });
      }
      if (outcome.kind === 'prepared') {
        return reply.code(409).send({ error: 'This drink has already been made, ask the organiser to cancel it' });
      }
      return reply.send(outcome.order);
    }
  );
}
