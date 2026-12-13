# Return Links (Registration Tokens)

**Status:** implemented 2026-12-13 (`80449b7`, `22c683d`, `6d3c069`, `cb1688c`, `55fa257`, `217a2cf`). The drinks ordering page (client) will use it when built. Current behaviour is summarised in `docs/architecture/security.md`.

## Problem

Public actions are authorised by the attendee's payment ID alone, and the public social page (`GET /socials/:id/public`) lists every attendee's ID. Anyone with the shared signup link can therefore:

- unregister another player — `DELETE /socials/:socialId/payments/:paymentId`
- order drinks on another player's tab — `POST /drinks/public/:socialId/orders`
- see another player's orders — `GET /drinks/public/:socialId/orders?attendeeId=`
- cancel another player's open orders — `PATCH /drinks/public/:socialId/orders/:orderId`

## Design

Two kinds of link:

| Link | Example | Who has it | Grants |
|---|---|---|---|
| **Signup link** (public) | `/register/{socialId}` | Anyone — shared in group chats | View the social, register |
| **Return link** (private) | `/register/{socialId}#t={token}` | The person who registered | Manage *their* registrations: add +1s, unregister, order drinks, view and cancel their orders |

Payment IDs stay public (the attendee list needs them). The **return token** is what authorises changes.

### Decisions

| Decision | Choice |
|---|---|
| When the token is created | On **registration**, not on page load. Chat-app link previews and bots would otherwise create junk tokens, and people often share the form by copying the address bar, which must never contain a private token. |
| Where the token lives in the URL | The **fragment** (`#t=…`). Fragments are never sent to servers, so they don't appear in API Gateway / CloudFront logs and don't leak via `Referer`. The page reads it and sends it to the API in a header. |
| Scope of a token | **One per person (registration group), per social.** Registering yourself + two friends gives one return link that manages all three. |
| Browser storage | **Convenience only.** The page also remembers the return link in `localStorage` so a returning visitor on the same device is recognised, but nothing depends on it. |
| Legacy payments (no token) | **Blocked.** Public actions on them return 403. The organiser can remove them or issue a return link. |
| Drink ordering | **Requires the token.** Nobody can order on a tab they didn't create. |
| Lost links / organiser-added attendees | The organiser can issue a return link; issuing rotates the token so old links stop working. |

## Flows

### Register (new person)

1. The player opens the signup link and registers one or more names: `POST /socials/:id/register` with **no** token header.
2. The server creates the payments, generates a token (32 random bytes, hex), and stores `SHA-256(token)` as `registrationTokenHash` on **every** payment created in this request.
3. The response returns the raw token **once**:

   ```jsonc
   {
     "payment": { /* first created payment, as today, minus registrationTokenHash */ },
     "payments": [ /* all created payments */ ],
     "registrationToken": "9f2c…",
     "social": { /* PublicSocialInfo */ }
   }
   ```

4. The page shows **"Your private link to manage your registration"** — the return link with a copy button and a "don't share this — anyone with it can change your registration" note — and saves it to `localStorage`. The address bar stays the public signup link.

### Return (existing person)

1. The player opens their return link. The page reads `#t=` and calls `GET /socials/:id/registration` with `X-Registration-Token: …`.
2. The server finds the social's payments whose `registrationTokenHash` matches and returns them: `{ payments: [{ id, name, waitlistPosition }] }`. A missing or wrong token returns 403.
3. The page shows "Your registrations" with remove buttons, an **add another person** form, and a link to the drinks page.
4. If no `#t=` is present but `localStorage` has a return link for this social, the page uses that.

### Add a +1 later

`POST /socials/:id/register` **with** the token header: the new payments get the same `registrationTokenHash` (joining the group), and no new token is issued. A header with an invalid token returns 403 (it isn't silently treated as a new registration).

### Drinks

The drinks page (`/socials/:socialId/drinks#t=…`, or the return link from `localStorage`) shows **"Ordering for: You / Friend 1 / Friend 2"** — only the payments in the token's group. Each order is placed for one of them.

### Organiser-issued return link

```
POST /socials/:socialId/payments/:paymentId/return-link   (requireAuth)
→ { registrationToken, path: "/register/{socialId}#t=…" }   // the client prefixes its own origin
```

- If the payment is in a group, the **whole group** gets the new hash (the group stays together and the old link stops working).
- If the payment has no hash (organiser-added or legacy), it becomes a group of one.
- The organiser view gets a **"Copy return link"** action per attendee, used only on request.

## Server Changes

### Verification

A shared helper in `server/src/utils/registrationToken.ts` *(implemented in part 1)*:

```ts
generateRegistrationToken(): { token: string; hash: string }
hashRegistrationToken(token: string): string
readRegistrationToken(request): string | null        // 64 lowercase hex chars, else null
/** Payments whose hash matches the X-Registration-Token header (empty if none/invalid; legacy never match). */
findTokenGroup(payments: Payment[], request: Pick<FastifyRequest, 'headers'>): Payment[]
stripSecretFields(value: unknown): unknown           // used by the preSerialization hook
```

Comparison uses `crypto.timingSafeEqual` on the hashes. A plain SHA-256 is sufficient because the token is high-entropy random; a slow password hash isn't needed.

### Route changes

| Route | Change |
|---|---|
| `POST /socials/:id/register` | Issue a token (no header) or join the group (valid header); 403 on an invalid header |
| `GET /socials/:id/registration` | **New**, public: return the token's group |
| `DELETE /socials/:socialId/payments/:paymentId` | Require a token whose group contains `:paymentId`; 403 otherwise (including legacy payments) |
| `POST /drinks/public/:socialId/orders` | Require a token whose group contains `attendeeId` |
| `GET /drinks/public/:socialId/orders` | Token required; returns orders for **all** payments in the group (drop the `attendeeId` query) |
| `PATCH /drinks/public/:socialId/orders/:orderId` | Require a token whose group contains the order's attendee; drop `attendeeId` from the body |
| `POST /socials/:socialId/payments/:paymentId/return-link` | **New**, organiser-only: issue or rotate |

All 403s use `{ error: 'Invalid registration token' }`. Date cutoffs, the waitlist rule and the transition rules stay as they are.

### Never leaking the hash

`Payment.registrationTokenHash?: string` (server type only — **not** mirrored on the client). An app-level `preSerialization` hook in `index.ts` runs `stripSecretFields` on every JSON response, removing the key at any depth. This covers every current and future route, rather than relying on each route to strip it. *(Implemented in part 1; removing the hook makes 7 of 9 payment-returning routes leak the hash.)*

## Client Changes

| File | Change |
|---|---|
| `client/src/api.ts` | `selfRegisterForSocial(socialId, name, token?)`; new `getMyRegistration(socialId, token)`; `deletePaymentFromSocial(…, token)`; drinks public calls take the token; organiser `issueReturnLink(socialId, paymentId)` |
| `client/src/types.ts` | Register response gains `registrationToken` and `payments` |
| `client/src/pages/SelfRegisterPage.tsx` | Read `#t=`; show the return-link panel after registering; "Your registrations" view; store the token under `selfRegister_returnToken_{socialId}` (the old `selfRegister_paymentIds_{socialId}` key is deleted on load) |
| Organiser attendee list | "Copy return link" action |
| Future `PublicDrinkOrderPage` | "Ordering for" picker limited to the token's group |

Atomic Design rules apply: the template gets the return link and the group as props; only the page reads the URL, `localStorage` and calls the API.

## Rollout

1. Server and client ship together (the register response and the public routes change shape).
2. On deploy, every existing payment is legacy: its players can't unregister themselves or order drinks until the organiser issues a return link. Socials whose date has passed are unaffected (cutoffs already apply).
3. Docs updated: security.md, openapi.yaml, backend/frontend architecture, BACKEND_STANDARDS, the drinks plan and AGENTS.md.

## Security Notes

- **Reading is still URL-obscurity:** the public page shows names and paid status to anyone with the signup link. Return links protect *actions*, not visibility.
- **A return link is a bearer credential:** anyone it's forwarded to can act as that group. The UI warns about this, and the organiser can rotate it.
- **`localStorage`** is readable by scripts on the page — acceptable here (the page loads only its own bundle), and the link itself is the real credential.
- **No expiry needed:** tokens only matter until the social's date passes, when the cutoffs block self-service changes.
