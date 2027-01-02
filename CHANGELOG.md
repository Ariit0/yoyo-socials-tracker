# Changelog

Notable changes to the Yoyo Badminton Social Tracker, by app version: the `v…` in the footer, taken from `client/package.json`. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

Changes land under **Unreleased**. When bumping the version, rename that section to the new version and date, and start a fresh **Unreleased** above it.

## [Unreleased]

## [0.4.1] - 2027-01-02

### Changed

- The theme picker is now in the header for every signed-in role, including the drinks-only login, not just admins.

## [0.4.0] - 2026-12-29

### Added

- Organisers can install the app on their phone's home screen. It opens full screen on the dashboard, or on Drinks for the drinks-only login.
- Select several drinks at once to add to or remove from a social's menu, with Select all and Deselect all. Undo brings back everything removed.

### Changed

- Adding a catalog drink to a social's menu is now tick, then Add selected, instead of one tap per drink.

### Fixed

- On phones, the remove button on a social's menu no longer drops onto its own line.

## [0.3.1] - 2026-12-27

### Added

- Edit, add or clear a session's start and end time from its details on the admin dashboard.

## [0.3.0] - 2026-12-22

### Added

- Theme picker in the admin header: Default or Yoyo Tea, remembered on each device. The register page always uses Yoyo Tea for players.
- Shuttle mascot, a shuttlecock with legs: a running loading indicator on the register page, and beside the admin heading, where it runs while hovered.
- Favicon.

### Changed

- Default (starred) drinks can't be removed from the catalog. The remove button is disabled until the drink is unstarred.
- The frontend is uploaded with cache headers: `index.html` is revalidated on every visit and hashed assets are cached for a year. Phones pick up a new deploy without a hard refresh.
- `./deploy.sh cleanup` now deletes old frontend build files, after listing them and asking. It replaces the S3 lifecycle rule.
- The admin dashboard fits phones:
  - the New Badminton Social form puts one field per row at 600px and below, and no fields are pushed off-screen;
  - the pricing option buttons are smaller on phones;
  - the stat cards fill their row, so a card on its own row spans the full width;
  - wide tables scroll inside their card instead of widening the page.

### Fixed

- The S3 lifecycle rule deleted the whole live frontend a week after each deploy.
- The register page briefly showed "Registration Unavailable" while loading.
- Filled icons, such as the default-drink star, showed as outlines.
- Terraform managed the frontend bucket policy twice, flipping it between public and CloudFront-only on every apply. It's now CloudFront-only.
- `deploy.sh` reported successful CloudFront invalidations as failures.
- Attendance marks now survive a page refresh. They were always saved, but the dashboard never loaded them back: each attendee in a social now carries `attended`.
- Marking one attendee present no longer briefly changes the attendance count of every social.
- Removing an attendee no longer briefly resets that social's attendance count.
- A failed attendance save now shows an error instead of failing silently.

### Security

- Removed the timestamped Terraform state backups from git and ignored them, because they contained the admin password. The admin password was changed.

## [0.2.0] - 2026-12-14

### Added

- Organiser login with signed, stateless tokens (24 hours, extended on use), credentials in AWS Secrets Manager, and a sign-in-again modal when a token expires. A separate drinks-only login covers the Drinks screens.
- Player self-registration from a link:
  - private return links let players unregister, add +1s and order drinks;
  - same-day registration is allowed, and registration closes after the date, using the social's timezone.
- Headcount limits with a waitlist and automatic promotion.
- Attendance marking.
- Start and end times, calendar downloads (.ics) for the session and a payment reminder, and Google Calendar links.
- Drinks:
  - a catalog with toppings as add-ons, and a default catalog with starred defaults;
  - a menu per social, player ordering and "Your costs" on the register page;
  - drink payments and a prep queue;
  - Drinks screens for socials and the catalog.
- Yoyo Tea Moments branding on the register page.
- Toasts with Undo, and an error snackbar for network errors.
- App version in the footer.
- Soft-deleted data is purged after 14 days by a scheduled Lambda.

### Changed

- Money is stored as integer minor units with an ISO 4217 currency (AUD in the UI).
- The client moved to React Router v7 and TanStack Query, with optimistic updates.
- The API is served under `/badminton/` on API Gateway v2 at `api.ariito.com`, and the frontend over HTTPS through CloudFront at `socials.ariito.com`, with zero-downtime frontend deploys.
- UI rebuilt as an atomic-design component library with design tokens.

### Fixed

- Concurrent edits to payments are protected by optimistic locking.
- Many smaller fixes to registration dates, modals, forms and layout.

## [0.1.0] - 2026-12-05

### Added

- First version: create badminton socials with court and shuttle costs, split costs evenly or set a fixed price, track attendees and who has paid, and a self-registration page. A Fastify backend with a JSON file store and a React frontend.

[Unreleased]: https://github.com/Ariit0/yoyo-socials-tracker/compare/6b03b80...HEAD
[0.4.1]: https://github.com/Ariit0/yoyo-socials-tracker/compare/24d6a09...6b03b80
[0.4.0]: https://github.com/Ariit0/yoyo-socials-tracker/compare/f20f48b...24d6a09
[0.3.1]: https://github.com/Ariit0/yoyo-socials-tracker/compare/6824ccc...f20f48b
[0.3.0]: https://github.com/Ariit0/yoyo-socials-tracker/compare/ef597dd...6824ccc
[0.2.0]: https://github.com/Ariit0/yoyo-socials-tracker/compare/1db35f4...ef597dd
[0.1.0]: https://github.com/Ariit0/yoyo-socials-tracker/commit/1db35f4
