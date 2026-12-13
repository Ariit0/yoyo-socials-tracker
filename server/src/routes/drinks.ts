import { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { v4 as uuidv4 } from 'uuid';
import { readStore, updateStore, readDrinks, updateDrinks } from '../store/index.js';
import { MasterDrink, SocialDrink, DrinkOrder, DrinkOrderStatus, StoreData } from '../types.js';
import { verifyAuth } from './auth.js';

interface CreateMasterDrinkBody {
  name: string;
  priceCents: number;
  kind?: 'drink' | 'topping';
}

interface UpdateMasterDrinkBody {
  name?: string;
  priceCents?: number;
  kind?: 'drink' | 'topping';
  active?: boolean;
}

interface CreateSocialDrinkBody {
  masterDrinkId?: string;
  name: string;
  priceCents: number;
  kind?: 'drink' | 'topping';
}

interface PlaceDrinkOrderBody {
  attendeeId: string;
  attendeeName: string;
  drinkId: string;
  qty: number;
  note?: string;
}

interface UpdateDrinkOrderBody {
  status?: DrinkOrderStatus;
  qty?: number;
  note?: string;
}

export default async function drinksPlugin(f: FastifyInstance) {
  // ─── Admin endpoints (auth-guarded) ───

  f.get('/admin/master', async (request: FastifyRequest, reply: FastifyReply) => {
    verifyAuth(request);
    const store = await readStore();
    const masterDrinks = store.masterDrinks ?? [];
    return masterDrinks;
  });

  f.post('/admin/master', async (request: FastifyRequest<{ Body: CreateMasterDrinkBody }>, reply: FastifyReply) => {
    verifyAuth(request);
    const { name, priceCents, kind } = request.body;
    if (!name || priceCents == null) {
      return reply.code(400).send({ error: 'name and priceCents are required' });
    }

    const now = new Date().toISOString();
    const drink: MasterDrink = {
      id: uuidv4(),
      name,
      priceCents,
      kind: kind ?? 'drink',
      active: true,
      createdUTC: now,
      updatedUTC: now,
    };

    await updateStore((data: StoreData) => {
      if (!data.masterDrinks) data.masterDrinks = [];
      data.masterDrinks.push(drink);
      return drink;
    });

    return reply.code(201).send(drink);
  });

  f.patch('/admin/master/:id', async (request: FastifyRequest<{ Params: { id: string }; Body: UpdateMasterDrinkBody }>, reply: FastifyReply) => {
    verifyAuth(request);
    const { id } = request.params;
    const body = request.body;

    // Read first to validate existence.
    const store = await readStore();
    const masterDrinks = store.masterDrinks ?? [];
    const existing = masterDrinks.find((d) => d.id === id);
    if (!existing) return reply.code(404).send({ error: 'Master drink not found' });

    const result = await updateStore((data: StoreData) => {
      const drinks = data.masterDrinks ?? [];
      const idx = drinks.findIndex((d) => d.id === id);
      if (idx === -1) return null;

      const drink = drinks[idx];
      if (body.name != null) drink.name = body.name;
      if (body.priceCents != null) drink.priceCents = body.priceCents;
      if (body.kind != null) drink.kind = body.kind;
      if (body.active != null) drink.active = body.active;
      drink.updatedUTC = new Date().toISOString();
      return drink;
    });

    if (!result) return reply.code(404).send({ error: 'Master drink not found' });
    return reply.code(200).send(result);
  });

  f.delete('/admin/master/:id', async (request: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) => {
    verifyAuth(request);
    const { id } = request.params;

    // Read first to validate existence.
    const store = await readStore();
    const masterDrinks = store.masterDrinks ?? [];
    const existing = masterDrinks.find((d) => d.id === id);
    if (!existing) return reply.code(404).send({ error: 'Master drink not found' });

    await updateStore((data: StoreData) => {
      const drinks = data.masterDrinks ?? [];
      const idx = drinks.findIndex((d) => d.id === id);
      if (idx === -1) return null;
      drinks.splice(idx, 1);
      return { deleted: true };
    });

    return reply.code(204).send();
  });

  // ─── Social menu endpoints (admin) ───

  f.get('/admin/social/:socialId/menu', async (request: FastifyRequest<{ Params: { socialId: string } }>, reply: FastifyReply) => {
    verifyAuth(request);
    const { socialId } = request.params;
    const drinks = await readDrinks(socialId);
    // Return social drinks (menu) from the store
    const store = await readStore();
    const socialDrinks = (store.socialDrinksBySocial as Map<string, SocialDrink[]>)?.get(socialId) ?? [];
    return socialDrinks;
  });

  f.post('/admin/social/:socialId/menu', async (request: FastifyRequest<{ Params: { socialId: string }; Body: CreateSocialDrinkBody }>, reply: FastifyReply) => {
    verifyAuth(request);
    const { socialId } = request.params;
    const { name, priceCents, kind, masterDrinkId } = request.body;

    if (!name || priceCents == null) {
      return reply.code(400).send({ error: 'name and priceCents are required' });
    }

    const now = new Date().toISOString();
    const socialDrink: SocialDrink = {
      id: uuidv4(),
      socialId,
      masterDrinkId: masterDrinkId ?? null,
      name,
      priceCents,
      kind: kind ?? 'drink',
      active: true,
      createdUTC: now,
      updatedUTC: now,
    };

    await updateStore((data: StoreData) => {
      if (!data.socialDrinksBySocial) data.socialDrinksBySocial = new Map();
      const map = data.socialDrinksBySocial;
      const existing = map.get(socialId) ?? [];
      existing.push(socialDrink);
      map.set(socialId, existing);
      return socialDrink;
    });

    return reply.code(201).send(socialDrink);
  });

  f.patch('/admin/social/:socialId/menu/:drinkId', async (request: FastifyRequest<{ Params: { socialId: string; drinkId: string }; Body: Partial<CreateSocialDrinkBody> }>, reply: FastifyReply) => {
    verifyAuth(request);
    const { socialId, drinkId } = request.params;
    const body = request.body;

    // Read first to validate existence.
    const store = await readStore();
    const socialDrinks = (store.socialDrinksBySocial as Map<string, SocialDrink[]>)?.get(socialId) ?? [];
    const existing = socialDrinks.find((d) => d.id === drinkId);
    if (!existing) return reply.code(404).send({ error: 'Social drink not found' });

    const result = await updateStore((data: StoreData) => {
      const map = (data.socialDrinksBySocial as Map<string, SocialDrink[]>) ?? new Map();
      const drinks = map.get(socialId) ?? [];
      const idx = drinks.findIndex((d) => d.id === drinkId);
      if (idx === -1) return null;

      const drink = drinks[idx];
      if (body.name != null) drink.name = body.name;
      if (body.priceCents != null) drink.priceCents = body.priceCents;
      if (body.kind != null) drink.kind = body.kind;
      if (body.masterDrinkId != null) drink.masterDrinkId = body.masterDrinkId;
      if (body.masterDrinkId === undefined) drink.masterDrinkId = body.masterDrinkId ?? null;
      drink.updatedUTC = new Date().toISOString();
      return drink;
    });

    if (!result) return reply.code(404).send({ error: 'Social drink not found' });
    return reply.code(200).send(result);
  });

  f.delete('/admin/social/:socialId/menu/:drinkId', async (request: FastifyRequest<{ Params: { socialId: string; drinkId: string } }>, reply: FastifyReply) => {
    verifyAuth(request);
    const { socialId, drinkId } = request.params;

    // Read first to validate existence.
    const store = await readStore();
    const socialDrinks = (store.socialDrinksBySocial as Map<string, SocialDrink[]>)?.get(socialId) ?? [];
    const existing = socialDrinks.find((d) => d.id === drinkId);
    if (!existing) return reply.code(404).send({ error: 'Social drink not found' });

    await updateStore((data: StoreData) => {
      const map = (data.socialDrinksBySocial as Map<string, SocialDrink[]>) ?? new Map();
      const drinks = map.get(socialId) ?? [];
      const idx = drinks.findIndex((d) => d.id === drinkId);
      if (idx === -1) return null;
      drinks.splice(idx, 1);
      map.set(socialId, drinks);
      return { deleted: true };
    });

    return reply.code(204).send();
  });

  // ─── Public endpoints ───

  f.get('/public/:socialId/menu', async (request: FastifyRequest<{ Params: { socialId: string } }>, reply: FastifyReply) => {
    const { socialId } = request.params;
    const store = await readStore();
    const socialDrinks = (store.socialDrinksBySocial as Map<string, SocialDrink[]>)?.get(socialId) ?? [];
    const activeDrinks = socialDrinks.filter((d) => d.active);
    return activeDrinks;
  });

  f.get('/public/:socialId/orders', async (request: FastifyRequest<{ Params: { socialId: string } }>, reply: FastifyReply) => {
    const { socialId } = request.params;
    const orders = await readDrinks(socialId);
    return orders;
  });

  f.post('/public/:socialId/orders', async (request: FastifyRequest<{ Params: { socialId: string }; Body: PlaceDrinkOrderBody }>, reply: FastifyReply) => {
    const { socialId } = request.params;
    const { attendeeId, attendeeName, drinkId, qty, note } = request.body;

    if (!attendeeId || !attendeeName || !drinkId || qty == null || qty < 1) {
      return reply.code(400).send({ error: 'attendeeId, attendeeName, drinkId, and qty (>= 1) are required' });
    }

    // Validate drink exists and is active
    const store = await readStore();
    const socialDrinks = (store.socialDrinksBySocial as Map<string, SocialDrink[]>)?.get(socialId) ?? [];
    const drink = socialDrinks.find((d) => d.id === drinkId);
    if (!drink || !drink.active) {
      return reply.code(404).send({ error: 'Drink not found or inactive' });
    }

    // Validate attendee exists
    const social = store.socials.find((s) => s.id === socialId);
    if (!social) {
      return reply.code(404).send({ error: 'Social not found' });
    }

    const attendee = social.participantNames?.find(
      (name) => name.toLowerCase().trim() === attendeeName.toLowerCase().trim()
    );
    if (!attendee) {
      return reply.code(404).send({ error: 'Attendee not found in this social' });
    }

    const now = new Date().toISOString();
    const order: DrinkOrder = {
      id: uuidv4(),
      socialId,
      attendeeId,
      attendeeName,
      drinkId,
      qty,
      unitCents: drink.priceCents,
      status: 'pending',
      note: note ?? null,
      createdUTC: now,
      updatedUTC: now,
    };

    await updateDrinks(socialId, (orders) => {
      orders.push(order);
      return order;
    });

    return reply.code(201).send(order);
  });

  f.patch('/public/:socialId/orders/:orderId', async (request: FastifyRequest<{ Params: { socialId: string; orderId: string }; Body: UpdateDrinkOrderBody }>, reply: FastifyReply) => {
    const { socialId, orderId } = request.params;
    const { status, qty, note } = request.body;

    if (status == null && qty == null && note == null) {
      return reply.code(400).send({ error: 'At least one of status, qty, or note is required' });
    }

    // Read first to validate existence.
    const orders = await readDrinks(socialId);
    const existing = orders.find((o) => o.id === orderId);
    if (!existing) return reply.code(404).send({ error: 'Order not found' });

    const result = await updateDrinks(socialId, (allOrders) => {
      const idx = allOrders.findIndex((o) => o.id === orderId);
      if (idx === -1) return null;

      const order = allOrders[idx];
      if (status != null) order.status = status;
      if (qty != null && qty >= 1) order.qty = qty;
      if (note != null) order.note = note;
      order.updatedUTC = new Date().toISOString();
      return order;
    });

    if (!result) return reply.code(404).send({ error: 'Order not found' });
    return reply.code(200).send(result);
  });

  f.delete('/public/:socialId/orders/:orderId', async (request: FastifyRequest<{ Params: { socialId: string; orderId: string } }>, reply: FastifyReply) => {
    const { socialId, orderId } = request.params;

    // Read first to validate existence.
    const orders = await readDrinks(socialId);
    const existing = orders.find((o) => o.id === orderId);
    if (!existing) return reply.code(404).send({ error: 'Order not found' });

    await updateDrinks(socialId, (allOrders) => {
      const idx = allOrders.findIndex((o) => o.id === orderId);
      if (idx === -1) return null;
      allOrders.splice(idx, 1);
      return { deleted: true };
    });

    return reply.code(204).send();
  });

  // ─── Social menu sync (copy from previous social) ───

  f.post('/admin/social/:socialId/sync-menu', async (request: FastifyRequest<{ Params: { socialId: string } }>, reply: FastifyReply) => {
    verifyAuth(request);
    const { socialId } = request.params;

    const store = await readStore();
    const socials = store.socials.filter((s) => !s.deletedUTC && s.id !== socialId).sort((a, b) => b.date.localeCompare(a.date));

    if (socials.length === 0) {
      return reply.code(404).send({ error: 'No previous social found to copy menu from' });
    }

    const sourceSocialId = socials[0].id;
    const sourceDrinks = (store.socialDrinksBySocial as Map<string, SocialDrink[]>)?.get(sourceSocialId) ?? [];

    const now = new Date().toISOString();
    const newDrinks: SocialDrink[] = sourceDrinks.map((d) => ({
      ...d,
      id: uuidv4(),
      socialId,
      createdUTC: now,
      updatedUTC: now,
    }));

    await updateStore((data: StoreData) => {
      if (!data.socialDrinksBySocial) data.socialDrinksBySocial = new Map();
      const map = data.socialDrinksBySocial;
      map.set(socialId, newDrinks);
      return { copied: newDrinks.length };
    });

    return reply.code(201).send({ socialId, copiedCount: newDrinks.length });
  });
}
