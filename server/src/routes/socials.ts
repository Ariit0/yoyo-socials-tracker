import { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { v4 as uuidv4 } from 'uuid';
import {
  readStore,
  updateStore,
  updatePayments,
  readAttendances,
  updateAttendances,
  readCatalogDrinks,
  readDrinkMenu,
  readDrinkOrders,
  updateDrinkMenu,
} from '../store/index.js';
import { Payment, PricingMode, Social, SocialSummary } from '../types.js';
import {
  buildSocialSummary,
  calculateChargePerPerson,
  reassignWaitlistPositions,
  resolvePricingMode,
  syncUnpaidDistributedPayments,
} from '../utils/costCalculator.js';
import { DEFAULT_CURRENCY, isCurrencyCode, isValidMinorAmount, socialCurrency } from '../utils/currency.js';
import { getTodayInTimezone } from '../utils/date.js';
import {
  REGISTRATION_TOKEN_HEADER,
  findTokenGroup,
  generateRegistrationToken,
} from '../utils/registrationToken.js';
import { requireAuth } from './auth.js';
import { defaultCatalogDrinks, menuDrinkFromCatalog } from '../utils/drinkMenu.js';
import { buildIcs, paymentReminderEvent, slug, socialEvent } from '../utils/ics.js';

/** `inline` so iOS Safari shows "Add to Calendar"; other browsers download the file. */
function sendIcs(reply: FastifyReply, body: string, filename: string) {
  return reply
    .header('Content-Type', 'text/calendar; charset=utf-8')
    .header('Content-Disposition', `inline; filename="${filename}"`)
    .header('Cache-Control', 'no-store')
    .send(body);
}

interface CreateSocialBody {
  name?: string;
  date?: string;
  timezone?: string;
  startTime?: string;
  endTime?: string;
  note?: string;
  courtCostPerHourMinor?: number; // integer minor units of the social's currency
  tubesCostPerSessionMinor?: number;
  tubesUsed?: number;
  durationHours?: number;
  pricingMode?: PricingMode;
  fixedPriceMinor?: number;
  /** Put the catalog's default drinks (isDefault) on the new social's menu. */
  addDefaultDrinks?: boolean;
  headcountLimit?: number;
  currency?: string; // ISO 4217; defaults to AUD
  participantNames?: string[];
}

interface UpdateSocialBody extends CreateSocialBody {
  deletedUTC?: string | null; // ISO 8601 — set to soft-delete, null to un-delete
  headcountLimit?: number;
}

interface AddPaymentBody {
  participantName?: string;
  participantNames?: string[];
  amountMinor?: number;
  paid?: boolean;
}

interface RegisterBody {
  name?: string;
  names?: string[];
}

export interface PublicSocialInfo {
  id: string;
  name: string;
  date: string;
  startTime?: string;
  endTime?: string;
  timezone?: string;
  note?: string;
  headcountLimit?: number;
  currency: string; // ISO 4217 — for formatting drink prices
  /** Distributed costs are only final after the session, so players aren't shown them early. */
  pricingMode: PricingMode;
  durationHours: number;
  participants: number;
  attendees: Array<{ id: string; name: string; paid: boolean; waitlistPosition?: number | null }>;
}

function toNonNegativeNumber(value: unknown, fallback: number): number {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

const SOCIAL_MONEY_FIELDS = ['courtCostPerHourMinor', 'tubesCostPerSessionMinor', 'fixedPriceMinor'] as const;

/** The first money field that is present but not a non-negative integer of minor units, if any. */
function invalidMoneyField(data: CreateSocialBody): string | undefined {
  return SOCIAL_MONEY_FIELDS.find((key) => data[key] !== undefined && !isValidMinorAmount(data[key]));
}

function normalizeOptionalNote(note?: string): string | undefined {
  if (typeof note !== 'string') return undefined;
  const trimmed = note.trim();
  return trimmed || undefined;
}

function cleanUniqueNames(names?: string[]): string[] {
  if (!Array.isArray(names)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of names) {
    const trimmed = String(raw).trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
  }
  return result;
}

function toPublicSocialInfo(summary: SocialSummary): PublicSocialInfo {
  return {
    id: summary.id,
    name: summary.name,
    date: summary.date,
    startTime: summary.startTime,
    endTime: summary.endTime,
    timezone: summary.timezone,
    note: summary.note,
    headcountLimit: summary.headcountLimit,
    currency: socialCurrency(summary),
    pricingMode: summary.pricingMode,
    durationHours: summary.durationHours,
    participants: summary.participants,
    attendees: summary.payments.map((p) => ({
      id: p.id,
      name: p.participantName,
      paid: p.paid,
      waitlistPosition: p.waitlistPosition ?? undefined,
    })),
  };
}

export default async function socialsPlugin(f: FastifyInstance) {
  // Public endpoints
  f.get(
    '/:id/public',
    async (request: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) => {
      const store = await readStore();
      const social = store.socials.find((x) => x.id === request.params.id);
      if (!social || social.deletedUTC) return reply.code(404).send({ error: 'Social not found' });
      const payments = store.payments.filter((p) => p.socialId === social.id);
      reply.send(toPublicSocialInfo(buildSocialSummary(social, payments, store.attendances)));
    }
  );

  // "Add to calendar" files. Real URLs (not data: links) so iOS opens its calendar sheet.
  f.get<{ Params: { id: string } }>('/:id/public/event.ics', async (request, reply) => {
    const store = await readStore();
    const social = store.socials.find((x) => x.id === request.params.id);
    if (!social || social.deletedUTC) return reply.code(404).send({ error: 'Social not found' });
    const event = socialEvent(social);
    if (!event) return reply.code(404).send({ error: 'This social has no start and end time' });
    return sendIcs(reply, buildIcs(event), `${slug(social.name)}.ics`);
  });

  f.get<{ Params: { id: string }; Querystring: { owedMinor?: string } }>(
    '/:id/public/payment-reminder.ics',
    async (request, reply) => {
      const raw = request.query.owedMinor;
      const owedMinor = raw === undefined || raw === '' ? undefined : Number(raw);
      if (owedMinor !== undefined && !isValidMinorAmount(owedMinor)) {
        return reply.code(400).send({ error: 'owedMinor must be a non-negative integer' });
      }
      const store = await readStore();
      const social = store.socials.find((x) => x.id === request.params.id);
      if (!social || social.deletedUTC) return reply.code(404).send({ error: 'Social not found' });
      const event = paymentReminderEvent(social, owedMinor, socialCurrency(social));
      return sendIcs(reply, buildIcs(event), `pay-for-${slug(social.name)}.ics`);
    }
  );

  f.post(
    '/:id/register',
    async (
      request: FastifyRequest<{ Params: { id: string }; Body: RegisterBody }>,
      reply: FastifyReply
    ) => {
      const body = request.body ?? {};
      const names = cleanUniqueNames(
        body.names ?? (body.name ? [body.name] : [])
      );
      if (names.length === 0) {
        return reply.code(400).send({ error: 'Please enter your name' });
      }

      const store = await readStore();
      const social = store.socials.find((s) => s.id === request.params.id);
      if (!social || social.deletedUTC) return reply.code(404).send({ error: 'Social not found' });

      const today = getTodayInTimezone(social.timezone);
      if (social.date < today) {
        return reply.code(403).send({
          error: `Registration is closed for this session. The event date (${social.date}) has passed.`,
        });
      }

      // Return-link token: no header starts a new registration group (a token is issued);
      // a valid header adds these names to the caller's group. Any other header is rejected
      // rather than silently treated as a new registration.
      const joiningGroup = request.headers[REGISTRATION_TOKEN_HEADER] !== undefined;
      const issued = joiningGroup ? null : generateRegistrationToken();

      const outcome = await updatePayments(request.params.id, (socialPayments) => {
        const group = joiningGroup ? findTokenGroup(socialPayments, request) : [];
        const groupHash = issued?.hash ?? group[0]?.registrationTokenHash;
        if (!groupHash) return { status: 'invalid_token' as const };

        const existingKeys = new Set(socialPayments.map((p) => p.participantName.trim().toLowerCase()));
        for (const candidate of names) {
          if (existingKeys.has(candidate.toLowerCase())) {
            return { status: 'conflict' as const, duplicateName: candidate };
          }
        }

        const now = new Date().toISOString();

        // Determine active count and current max waitlist position
        const activePayments = socialPayments.filter(
          (p) => p.waitlistPosition == null
        );
        const hasLimit = typeof social.headcountLimit === 'number' && social.headcountLimit > 0;
        const activeCount = activePayments.length;

        // Sort existing waitlist by position for promotion logic
        const waitlistPayments = socialPayments
          .filter((p) => p.waitlistPosition != null)
          .sort((a, b) => (a.waitlistPosition ?? 0) - (b.waitlistPosition ?? 0));

        const created: Payment[] = [];
        let nextWaitlistPosition = waitlistPayments.length + 1;

        for (const participantName of names) {
          const defaultAmount = calculateChargePerPerson(social, activeCount + created.length + 1);
          const payment: Payment = {
            id: uuidv4(),
            socialId: social.id,
            participantName,
            amountMinor: defaultAmount,
            paid: false,
            createdAt: now,
            createdUTC: now,
            updatedUTC: now,
            version: 1,
            registrationTokenHash: groupHash,
          };

          if (hasLimit && activeCount + created.length >= social.headcountLimit!) {
            // Waitlist
            payment.waitlistPosition = nextWaitlistPosition;
            nextWaitlistPosition++;
          } else {
            // Active
            payment.waitlistPosition = null;
          }

          created.push(payment);
        }

        socialPayments.push(...created);

        // Promote waitlist attendees: shift positions down by the number of new active spots
        // (which is the number of created payments that fit within the limit)
        const activeSpotsFilled = created.filter((p) => p.waitlistPosition == null).length;
        if (activeSpotsFilled > 0 && hasLimit) {
          for (const wp of waitlistPayments) {
            const newPos = (wp.waitlistPosition ?? 0) - activeSpotsFilled;
            if (newPos <= 0) {
              wp.waitlistPosition = null; // promote to active
            } else {
              wp.waitlistPosition = newPos;
            }
            wp.updatedUTC = now;
          }
        }

        syncUnpaidDistributedPayments(socialPayments, social);

        return {
          status: 'ok' as const,
          payments: created,
          summary: buildSocialSummary(social, socialPayments, store.attendances),
        };
      });

      // Create attendance records for new attendees (outside updatePayments callback).
      if (outcome.status === 'ok') {
        const now = new Date().toISOString();
        await updateAttendances((attendances) => {
          for (const payment of outcome.payments) {
            const existingIdx = attendances.findIndex(
              (a) => a.paymentId === payment.id
            );
            if (existingIdx < 0) {
              attendances.push({
                paymentId: payment.id,
                attended: false,
                updatedUTC: now,
              });
            }
          }
          return attendances;
        });
      }

      if (outcome.status === 'invalid_token') {
        return reply.code(403).send({ error: 'Invalid registration token' });
      }
      if (outcome.status === 'conflict') {
        return reply.code(409).send({
          error: `${outcome.duplicateName} is already registered for this social`,
        });
      }

      reply.code(201).send({
        payment: outcome.payments[0],
        payments: outcome.payments,
        // Returned once, only when a new group was created. The client builds the return link from it.
        ...(issued ? { registrationToken: issued.token } : {}),
        social: toPublicSocialInfo(outcome.summary),
      });
    }
  );

  /** The caller's registration group, identified by their return-link token. */
  f.get<{ Params: { id: string } }>('/:id/registration', async (request, reply) => {
    const store = await readStore();
    const social = store.socials.find((x) => x.id === request.params.id);
    if (!social || social.deletedUTC) return reply.code(404).send({ error: 'Social not found' });

    const group = findTokenGroup(
      store.payments.filter((p) => p.socialId === social.id),
      request
    );
    if (group.length === 0) return reply.code(403).send({ error: 'Invalid registration token' });

    return reply.send({
      // The caller's own court-share amounts only — the public page never shows amounts.
      payments: group.map((p) => ({
        id: p.id,
        name: p.participantName,
        waitlistPosition: p.waitlistPosition ?? null,
        amountMinor: p.amountMinor,
        paid: p.paid,
      })),
    });
  });

  /**
   * Organiser issues a return link for an attendee (lost link, or added by the organiser).
   * Rotates the token for the attendee's whole registration group, so old links stop working;
   * an attendee without a group (organiser-added or legacy) becomes a group of one.
   * Returns a path; the client prefixes its own origin.
   */
  f.post<{ Params: { socialId: string; paymentId: string } }>(
    '/:socialId/payments/:paymentId/return-link',
    { preHandler: requireAuth },
    async (request, reply) => {
      const { socialId, paymentId } = request.params;
      const store = await readStore();
      const social = store.socials.find((x) => x.id === socialId);
      if (!social || social.deletedUTC) return reply.code(404).send({ error: 'Social not found' });

      const issued = generateRegistrationToken();
      const found = await updatePayments(socialId, (socialPayments) => {
        const payment = socialPayments.find((p) => p.id === paymentId);
        if (!payment) return false;
        const oldHash = payment.registrationTokenHash;
        const group = oldHash
          ? socialPayments.filter((p) => p.registrationTokenHash === oldHash)
          : [payment];
        const now = new Date().toISOString();
        for (const p of group) {
          p.registrationTokenHash = issued.hash;
          p.updatedUTC = now; // the store bumps version on write
        }
        return true;
      });
      if (!found) return reply.code(404).send({ error: 'Payment not found' });

      return reply.send({
        registrationToken: issued.token,
        path: `/register/${socialId}#t=${issued.token}`,
      });
    }
  );

  // Protected endpoints
  f.get('/', { preHandler: requireAuth }, async (_request, reply) => {
    const store = await readStore();
    const summaries = store.socials
      .filter((s) => !s.deletedUTC)
      .map((social) =>
        buildSocialSummary(
          social,
          store.payments.filter((p) => p.socialId === social.id),
          store.attendances
        )
      )
      .sort((a, b) => {
        // Future-dated sessions first, past-dated sessions last
        const today = new Date().toISOString().slice(0, 10);
        const aIsFuture = a.date >= today;
        const bIsFuture = b.date >= today;
        if (aIsFuture !== bIsFuture) return bIsFuture ? 1 : -1;
        // Within the same group: date descending (newest first)
        const dateCmp = b.date.localeCompare(a.date);
        if (dateCmp !== 0) return dateCmp;
        // Same date: createdUTC descending (most recently created first)
        return b.createdUTC.localeCompare(a.createdUTC);
      });
    reply.send(summaries);
  });

  f.get<{ Params: { id: string } }>('/:id', { preHandler: requireAuth }, async (request, reply) => {
    const store = await readStore();
    const social = store.socials.find((x) => x.id === request.params.id);
    if (!social || social.deletedUTC) return reply.code(404).send({ error: 'Social not found' });
    const payments = store.payments.filter((p) => p.socialId === social.id);
    reply.send(buildSocialSummary(social, payments, store.attendances));
  });

  f.post<{ Body: CreateSocialBody }>('/', { preHandler: requireAuth }, async (request, reply) => {
    const data = request.body ?? {};
    const names = cleanUniqueNames(data.participantNames);
    if (data.currency !== undefined && !isCurrencyCode(data.currency)) {
      return reply.code(400).send({ error: 'currency must be an ISO 4217 code, e.g. AUD' });
    }

    const badMoney = invalidMoneyField(data);
    if (badMoney) {
      return reply.code(400).send({ error: `${badMoney} must be a non-negative integer (minor units, e.g. cents)` });
    }
    if (data.addDefaultDrinks !== undefined && typeof data.addDefaultDrinks !== 'boolean') {
      return reply.code(400).send({ error: 'addDefaultDrinks must be a boolean' });
    }

    const pricingMode = resolvePricingMode(data);
    const fixedPriceMinor = pricingMode === 'fixed' ? data.fixedPriceMinor ?? 0 : undefined;

    const now = new Date().toISOString();

    const newSocial: Social = {
      id: uuidv4(),
      name: (data.name ?? '').trim() || 'Unnamed Social',
      date: (data.date ?? '').trim() || new Date().toISOString().slice(0, 10),
      startTime: data.startTime?.trim() || undefined,
      endTime: data.endTime?.trim() || undefined,
      timezone: data.timezone?.trim() || undefined,
      note: normalizeOptionalNote(data.note),
      courtCostPerHourMinor: data.courtCostPerHourMinor ?? 0,
      tubesCostPerSessionMinor: data.tubesCostPerSessionMinor ?? 0,
      tubesUsed: toNonNegativeNumber(data.tubesUsed, 0),
      durationHours: Math.max(0.5, toNonNegativeNumber(data.durationHours, 1)),
      pricingMode,
      fixedPriceMinor,
      headcountLimit:
        typeof data.headcountLimit === 'number' && data.headcountLimit > 0
          ? data.headcountLimit
          : undefined,
      currency: data.currency ?? DEFAULT_CURRENCY,
      createdUTC: now,
      updatedUTC: now,
    };

    const chargePerPerson = calculateChargePerPerson(newSocial, names.length);
    const createdPayments: Payment[] = names.map((participantName) => ({
      id: uuidv4(),
      socialId: newSocial.id,
      participantName,
      amountMinor: chargePerPerson,
      paid: false,
      createdAt: now,
      createdUTC: now,
      updatedUTC: now,
      version: 1,
    }));

    const summary = await updateStore((store) => {
      store.socials.push(newSocial);
      store.payments.push(...createdPayments);
      return buildSocialSummary(newSocial, createdPayments, store.attendances);
    });

    if (data.addDefaultDrinks) {
      const defaults = defaultCatalogDrinks(await readCatalogDrinks(), socialCurrency(newSocial));
      if (defaults.length > 0) {
        await updateDrinkMenu(newSocial.id, (menu) => {
          menu.push(...defaults.map((d) => menuDrinkFromCatalog(d, newSocial.id, now)));
        });
      }
    }

    reply.code(201).send(summary);
  });

  f.patch<{ Params: { id: string }; Body: UpdateSocialBody }>(
    '/:id',
    { preHandler: requireAuth },
    async (request, reply) => {
      const data = request.body ?? {};

      // ── Soft-delete / un-delete ──────────────────────────────────
      // PATCH with `deletedUTC` set (any value) toggles the deleted state.
      // This uses PATCH (not DELETE) because the resource still exists
      // — only its `deletedUTC` field changes. See BACKEND_STANDARDS.md.
      if ('deletedUTC' in data) {
        const store = await readStore();
        const social = store.socials.find((s) => s.id === request.params.id);
        if (!social) return reply.code(404).send({ error: 'Social not found' });

        // Un-delete: clear deletedUTC
        if (data.deletedUTC === null) {
          if (!social.deletedUTC) return reply.code(404).send({ error: 'Social not found' });
          const updated = await updateStore((store) => {
            const idx = store.socials.findIndex((s) => s.id === request.params.id);
            if (idx === -1) return null;
            store.socials[idx] = { ...store.socials[idx], deletedUTC: null };
            return store.socials[idx];
          });
          if (!updated) return reply.code(404).send({ error: 'Social not found' });
          return reply.send({ deleted: true });
        }

        // Soft-delete: set deletedUTC
        if (social.deletedUTC) return reply.code(404).send({ error: 'Social not found' });

        const hasPayments = store.payments.some((p) => p.socialId === request.params.id);
        if (hasPayments) {
          return reply.code(409).send({ error: 'Cannot delete session with attendees' });
        }

        const updated = await updateStore((store) => {
          const idx = store.socials.findIndex((s) => s.id === request.params.id);
          if (idx === -1) return null;
          store.socials[idx] = { ...store.socials[idx], deletedUTC: data.deletedUTC };
          return store.socials[idx];
        });

        if (!updated) return reply.code(404).send({ error: 'Social not found' });
        return reply.send({ deleted: true });
      }

      // ── Normal update ────────────────────────────────────────────
      const badMoney = invalidMoneyField(data);
      if (badMoney) {
        return reply.code(400).send({ error: `${badMoney} must be a non-negative integer (minor units, e.g. cents)` });
      }
      if (data.currency !== undefined) {
        if (!isCurrencyCode(data.currency)) {
          return reply.code(400).send({ error: 'currency must be an ISO 4217 code, e.g. AUD' });
        }
        // Drink prices are snapshotted in the social's currency, so it is locked once drinks exist.
        const [menu, orders] = await Promise.all([
          readDrinkMenu(request.params.id),
          readDrinkOrders(request.params.id),
        ]);
        const store = await readStore();
        const current = store.socials.find((s) => s.id === request.params.id);
        if (
          current &&
          data.currency !== socialCurrency(current) &&
          (menu.some((d) => !d.deletedUTC) || orders.length > 0)
        ) {
          return reply.code(409).send({ error: 'Cannot change currency once the social has drinks or drink orders' });
        }
      }

      const updated = await updateStore((store) => {
        const idx = store.socials.findIndex((s) => s.id === request.params.id);
        if (idx === -1) return null;

        const existing = store.socials[idx];
        const nextPricingMode = data.pricingMode
          ? data.pricingMode
          : resolvePricingMode({
              pricingMode: existing.pricingMode,
              fixedPriceMinor: data.fixedPriceMinor ?? existing.fixedPriceMinor,
            });

        const nextFixedPriceMinor =
          nextPricingMode === 'fixed' ? data.fixedPriceMinor ?? existing.fixedPriceMinor ?? 0 : undefined;

        const nextSocial: Social = {
          ...existing,
          name: data.name !== undefined ? data.name.trim() || existing.name : existing.name,
          date: data.date !== undefined ? data.date.trim() || existing.date : existing.date,
          startTime: data.startTime !== undefined ? (data.startTime.trim() || undefined) : existing.startTime,
          endTime: data.endTime !== undefined ? (data.endTime.trim() || undefined) : existing.endTime,
          timezone: data.timezone !== undefined ? data.timezone.trim() || undefined : existing.timezone,
          note: data.note !== undefined ? normalizeOptionalNote(data.note) : existing.note,
          courtCostPerHourMinor: data.courtCostPerHourMinor ?? existing.courtCostPerHourMinor,
          tubesCostPerSessionMinor: data.tubesCostPerSessionMinor ?? existing.tubesCostPerSessionMinor,
          tubesUsed:
            data.tubesUsed !== undefined
              ? toNonNegativeNumber(data.tubesUsed, existing.tubesUsed)
              : existing.tubesUsed,
          durationHours:
            data.durationHours !== undefined
              ? Math.max(0.5, toNonNegativeNumber(data.durationHours, existing.durationHours))
              : existing.durationHours,
          pricingMode: nextPricingMode,
          fixedPriceMinor: nextFixedPriceMinor,
          headcountLimit:
            data.headcountLimit !== undefined && data.headcountLimit > 0
              ? data.headcountLimit
              : existing.headcountLimit,
          currency: data.currency ?? existing.currency,
          updatedUTC: new Date().toISOString(),
        };

        store.socials[idx] = nextSocial;

        const socialPayments = store.payments.filter((p) => p.socialId === nextSocial.id);
        const headcountLimitChanged =
          data.headcountLimit !== undefined &&
          data.headcountLimit > 0 &&
          data.headcountLimit !== existing.headcountLimit;

        // Reassign waitlist positions when headcount limit changes
        if (headcountLimitChanged) {
          const nextLimit = data.headcountLimit;
          if (nextLimit != null && nextLimit > 0) {
            reassignWaitlistPositions(socialPayments, nextLimit);
          }
        }

        // Recompute active payments after potential reassignment
        const activePayments = socialPayments.filter((p) => p.waitlistPosition == null);

        // Recalculate unpaid per-person cost
        const nextCharge = calculateChargePerPerson(nextSocial, activePayments.length);
        for (const payment of socialPayments) {
          if (!payment.paid && payment.amountMinor !== nextCharge) {
            payment.amountMinor = nextCharge;
          }
        }

        return buildSocialSummary(nextSocial, socialPayments, store.attendances);
      });

      if (!updated) return reply.code(404).send({ error: 'Social not found' });
      reply.send(updated);
    }
  );

  f.post<{ Params: { id: string }; Body: AddPaymentBody }>(
    '/:id/payments',
    { preHandler: requireAuth },
    async (request, reply) => {
      const data = request.body ?? {};
      const names = cleanUniqueNames(
        data.participantNames ?? (data.participantName ? [data.participantName] : [])
      );
      if (names.length === 0) {
        return reply.code(400).send({ error: 'Attendee name is required' });
      }

      if (data.amountMinor !== undefined && !isValidMinorAmount(data.amountMinor)) {
        return reply.code(400).send({ error: 'amountMinor must be a non-negative integer (minor units, e.g. cents)' });
      }

      const store = await readStore();
      const social = store.socials.find((s) => s.id === request.params.id);
      if (!social) return reply.code(404).send({ error: 'Social not found' });

      const outcome = await updatePayments(request.params.id, (socialPayments) => {
        const existingKeys = new Set(socialPayments.map((p) => p.participantName.trim().toLowerCase()));
        for (const candidate of names) {
          if (existingKeys.has(candidate.toLowerCase())) {
            return { status: 'conflict' as const, duplicateName: candidate };
          }
        }

        const now = new Date().toISOString();

        // Determine active count and current max waitlist position
        const activePayments = socialPayments.filter(
          (p) => p.waitlistPosition == null
        );
        const hasLimit = typeof social.headcountLimit === 'number' && social.headcountLimit > 0;
        const activeCount = activePayments.length;

        // Sort existing waitlist by position for promotion logic
        const waitlistPayments = socialPayments
          .filter((p) => p.waitlistPosition != null)
          .sort((a, b) => (a.waitlistPosition ?? 0) - (b.waitlistPosition ?? 0));

        const created: Payment[] = [];
        let nextWaitlistPosition = waitlistPayments.length + 1;

        for (const participantName of names) {
          const amountMinor = data.amountMinor ?? calculateChargePerPerson(social, activeCount + created.length + 1);
          const paid = Boolean(data.paid);
          const payment: Payment = {
            id: uuidv4(),
            socialId: social.id,
            participantName,
            amountMinor,
            paid,
            paidUTC: paid ? now : undefined,
            createdAt: now,
            createdUTC: now,
            updatedUTC: now,
            version: 1,
          };

          if (hasLimit && activeCount + created.length >= social.headcountLimit!) {
            // Waitlist
            payment.waitlistPosition = nextWaitlistPosition;
            nextWaitlistPosition++;
          } else {
            // Active
            payment.waitlistPosition = null;
          }

          created.push(payment);
        }

        socialPayments.push(...created);

        // Promote waitlist attendees: shift positions down by the number of new active spots
        const activeSpotsFilled = created.filter((p) => p.waitlistPosition == null).length;
        if (activeSpotsFilled > 0 && hasLimit) {
          for (const wp of waitlistPayments) {
            const newPos = (wp.waitlistPosition ?? 0) - activeSpotsFilled;
            if (newPos <= 0) {
              wp.waitlistPosition = null; // promote to active
            } else {
              wp.waitlistPosition = newPos;
            }
            wp.updatedUTC = now;
          }
        }

        if (data.amountMinor === undefined) {
          syncUnpaidDistributedPayments(socialPayments, social);
        }

        return {
          status: 'ok' as const,
          payments: created,
          summary: buildSocialSummary(social, socialPayments, store.attendances),
        };
      });

      // Create attendance records for new attendees (outside updatePayments callback).
      if (outcome.status === 'ok') {
        const now = new Date().toISOString();
        await updateAttendances((attendances) => {
          for (const payment of outcome.payments) {
            const existingIdx = attendances.findIndex(
              (a) => a.paymentId === payment.id
            );
            if (existingIdx < 0) {
              attendances.push({
                paymentId: payment.id,
                attended: false,
                updatedUTC: now,
              });
            }
          }
          return attendances;
        });
      }

      if (outcome.status === 'conflict') {
        return reply.code(409).send({
          error: `${outcome.duplicateName} is already on the attendee list for this social`,
        });
      }

      reply.code(201).send({
        payments: outcome.payments,
        social: outcome.summary,
      });
    }
  );

  f.delete(
    '/:socialId/payments/:paymentId',
    async (
      request: FastifyRequest<{ Params: { socialId: string; paymentId: string } }>,
      reply: FastifyReply
    ) => {
      const store = await readStore();
      const social = store.socials.find((s) => s.id === request.params.socialId);
      if (!social || social.deletedUTC) return reply.code(404).send({ error: 'Social not found' });

      const outcome = await updatePayments(request.params.socialId, (socialPayments) => {
        const idx = socialPayments.findIndex((p) => p.id === request.params.paymentId);
        if (idx === -1) return { status: 'missing' as const };
        // Only the registration group holding the return-link token may remove it; legacy
        // payments (no token hash) can only be removed by the organiser.
        if (!findTokenGroup(socialPayments, request).some((p) => p.id === request.params.paymentId)) {
          return { status: 'forbidden' as const };
        }
        socialPayments.splice(idx, 1);

        // Reassign waitlist positions based on headcount limit
        if (typeof social.headcountLimit === 'number' && social.headcountLimit > 0) {
          reassignWaitlistPositions(socialPayments, social.headcountLimit);
        }

        syncUnpaidDistributedPayments(socialPayments, social);
        return { status: 'ok' as const, summary: buildSocialSummary(social, socialPayments, store.attendances) };
      });

      if (outcome.status === 'missing') return reply.code(404).send({ error: 'Payment not found' });
      if (outcome.status === 'forbidden') return reply.code(403).send({ error: 'Invalid registration token' });

      // Cascade delete: remove the attendance record for the deleted payment.
      await updateAttendances((attendances) => {
        const idx = attendances.findIndex((a) => a.paymentId === request.params.paymentId);
        if (idx >= 0) attendances.splice(idx, 1);
        return attendances;
      });

      // Public route: return the public view, never the full summary (amounts, paid status).
      reply.send({ deleted: true, social: toPublicSocialInfo(outcome.summary) });
    }
  );
}
