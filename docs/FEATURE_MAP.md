# Feature map

Where each feature lives, by the words people use for it. Start here, open the files listed, and search wider only if they don't answer the question.

- Names in brackets are functions, components or types to search for in that file. There are no line numbers because they go stale.
- Every client call goes through `client/src/api.ts`, and data shapes are in `client/src/types.ts` and `server/src/types.ts` (kept in step by hand). They're only listed below where there's something specific to find.
- Server routes are under the `/badminton` prefix.

## Socials (admin dashboard, `/`)

| Say | Frontend | Backend |
|-----|----------|---------|
| **Social session**, session list, session details, expanded row | `client/src/components/organisms/SocialList.tsx` (`SocialList` = table, `SocialDetailPanel` = expanded row), `client/src/hooks/useSocials.ts` | `server/src/routes/socials.ts` (`GET /socials`, `PATCH /socials/:id`) |
| **New social**, create form | `client/src/components/organisms/SocialForm.tsx`, `client/src/hooks/useSocials.ts` (`createSocialMutation`) | `server/src/routes/socials.ts` (`POST /socials`) |
| **Session time**, note, headcount limit | `client/src/components/organisms/SocialList.tsx` (`handleSaveTime`, `handleSaveNote`, `handleUpdateHeadcountLimit`) | `server/src/routes/socials.ts` (`PATCH /socials/:id`) |
| **Costs**, pricing, distributed / fixed price, court cost, tubes, profit | `client/src/components/organisms/SocialList.tsx` (`handleSaveCostBreakdown`, `handleUpdatePricing`), preview in `client/src/components/organisms/SocialForm.tsx` | `server/src/utils/costCalculator.ts` |
| **Delete session**, undo, soft delete | `client/src/hooks/useSocials.ts` (`deleteSocialMutation`), `client/src/contexts/ToastStore.tsx` | `server/src/routes/socials.ts` (`PATCH` with `deletedUTC`), `server/src/store/purge.ts` |

## Attendees and payments

| Say | Frontend | Backend |
|-----|----------|---------|
| **Attendees**, add / remove attendee, duplicate names | `client/src/components/organisms/SocialList.tsx` (`handleAddAttendee`, `findUniqueName`) | `server/src/routes/socials.ts` (`POST /socials/:id/payments`), `server/src/routes/payments.ts` (`DELETE /payments/:id`) |
| **Paid / unpaid**, mark paid | `client/src/components/organisms/SocialList.tsx`, `client/src/hooks/useSocials.ts` (`togglePaidMutation`) | `server/src/routes/payments.ts` |
| **Attendance**, present / absent | `client/src/components/organisms/SocialList.tsx` (`handleToggleAttendance`), `client/src/hooks/useSocials.ts` (`toggleAttendanceMutation`) | `server/src/routes/attendance.ts` |
| **Waitlist** | `client/src/components/organisms/SocialList.tsx`, `client/src/components/templates/SelfRegisterView.tsx` | `server/src/utils/costCalculator.ts` (`reassignWaitlistPositions`), `server/src/routes/socials.ts` |
| **Debts**, who owes me (`/debt`) | `client/src/pages/DebtPage.tsx`, `client/src/components/templates/DebtSummary.tsx`; dashboard summary: `client/src/components/organisms/OwedSummary.tsx` | Uses `GET /socials` |

## Register page (public, `/register/:socialId`)

| Say | Frontend | Backend |
|-----|----------|---------|
| **Register page**, self-register, unregister, +1s | `client/src/pages/SelfRegisterPage.tsx` (data and state), `client/src/components/templates/SelfRegisterView.tsx` (layout) | `server/src/routes/socials.ts` (`/:id/public`, `/:id/register`, `/:id/registration`, `DELETE /:socialId/payments/:paymentId`) |
| **Return link**, private link, registration token | `client/src/utils/returnLink.ts`, `client/src/components/organisms/SocialList.tsx` (`handleCopyReturnLink`) | `server/src/utils/registrationToken.ts`, `server/src/routes/socials.ts` (`/return-link`) |
| **Your costs**, cost breakdown per person | `client/src/components/organisms/AttendeeCostBreakdown.tsx`, `client/src/utils/costBreakdown.ts` | Uses the registration and drink order routes |
| **Add to calendar**, payment reminder, `.ics` | `client/src/utils/calendar.ts`, `client/src/utils/paymentReminder.ts`, `client/src/components/atoms/CalendarLink.tsx` | `server/src/utils/ics.ts`, `server/src/routes/socials.ts` (`event.ics`, `payment-reminder.ics`) |
| **Player drink order** | `client/src/components/organisms/PublicDrinkOrder.tsx`, `client/src/hooks/useDrinks.ts` (`usePublicDrinks`) | `server/src/routes/drinks.ts` (`/public/:socialId/...`) |

## Drinks (`/drinks`)

All drinks routes are in `server/src/routes/drinks.ts`; all drinks queries and mutations are in `client/src/hooks/useDrinks.ts`.

| Say | Frontend | Backend |
|-----|----------|---------|
| **Drinks tab**, drinks per social (`/drinks`) | `client/src/pages/DrinkSocialsPage.tsx`, `client/src/components/templates/DrinkSocialsView.tsx`, `client/src/components/organisms/DrinkSocialList.tsx` | `GET /drinks/socials`, `server/src/utils/drinkOrderStatus.ts` (`summariseDrinkActivity`) |
| **Drink catalog**, default / starred drinks (`/drinks/catalog`) | `client/src/pages/DrinkCatalogPage.tsx`, `client/src/components/templates/DrinkCatalogView.tsx`, `client/src/components/organisms/DrinkCatalogTable.tsx`, `client/src/components/molecules/DrinkForm.tsx` | `/drinks/catalog`, `server/src/store/seed-drinks.ts` |
| **Social's drinks page** (`/drinks/:socialId`) | `client/src/pages/SocialDrinksPage.tsx`, `client/src/components/templates/SocialDrinksView.tsx` | See the three rows below |
| **Drink menu**, toppings, select all, add / remove several drinks | `client/src/components/organisms/SocialDrinkMenu.tsx` (`SelectionBar`), `client/src/hooks/useDrinks.ts` (`addMany`, `setRemoved`), `client/src/components/molecules/DrinkForm.tsx` | `/drinks/socials/:socialId/menu`, `server/src/utils/drinkMenu.ts` |
| **Drink payments**, order status, refund | `client/src/components/organisms/DrinkOrderList.tsx`, `client/src/utils/drinkOrderStatus.ts` | `/drinks/socials/:socialId/orders`, `server/src/utils/drinkOrderStatus.ts` |
| **Prep queue**, to make | `client/src/components/organisms/DrinkPrepList.tsx` | `/drinks/socials/:socialId/orders/:orderId/prepared` |

## Across the app

| Say | Frontend | Backend |
|-----|----------|---------|
| **Login**, auth, roles, drinks-only login, session expired | `client/src/pages/LoginPage.tsx`, `client/src/components/molecules/LoginForm.tsx`, `client/src/components/molecules/AuthExpiredModal.tsx`, `client/src/api.ts` (token handling) | `server/src/routes/auth.ts` (`requireAuth`, `requireDrinksAccess`) |
| **Routes**, header, nav, layout | `client/src/App.tsx` | `server/src/index.ts` (route registration, CORS), `client/vite.config.ts` (dev proxy) |
| **Money**, currency, cents | `client/src/utils/money.ts` | `server/src/utils/currency.ts` |
| **Error snackbar** | `client/src/contexts/ErrorStore.ts`, `client/src/components/molecules/ErrorBanner.tsx` | - |
| **Undo toast** | `client/src/contexts/ToastStore.tsx` | - |
| **Theme**, colours, styling | `client/src/contexts/ThemeContext.tsx`, `client/src/components/molecules/ThemePicker.tsx`, `client/src/styles/`, `client/src/styles.css` | - |
| **Mascot**, loading indicator | `client/src/components/atoms/ShuttleMascot.tsx`, `client/src/components/molecules/ShuttleLoader.tsx` | - |
| **Installed app**, PWA, home screen, app icon, `/start` | `client/public/manifest.json`, `client/public/*.png` (icons), `client/src/utils/installedApp.ts`, `client/src/components/molecules/OpenSessionLink.tsx`, `client/src/App.tsx` (`StartRoute`) | - |
| **Version footer** | `client/src/components/molecules/VersionFooter.tsx`, `client/package.json` | - |
| **Storage**, data files, S3, migrations | - | `server/src/store/index.ts` (picks the backend), `server/src/store.ts` (local JSON), `server/src/store-s3.ts` (prod), `server/src/store/store-migrate.ts` |
| **Purge**, scheduled cleanup | - | `server/src/store/purge.ts`, `server/src/lambda.ts`, `infrastructure/terraform/purge.tf` |
| **Deploy**, infrastructure | - | `deploy.sh`, `infrastructure/terraform/`, `docs/deployment/deployment-guide.md` |
