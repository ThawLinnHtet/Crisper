# Crisper: Project Specification

Version 1.0 · Status: Draft for build
Stack: Expo (React Native) + NestJS + PostgreSQL
Companion document: `Crisper-Design-System.md`

---

## 1. Overview

### 1.1 One-line summary

Crisper is a mobile app that scans your fridge, tracks what you have and when it expires, and suggests recipes that use up your food first.

### 1.2 Problem

- People open the fridge, don't know what to cook, and order takeout or buy more food.
- Food is forgotten and thrown away, which wastes money.
- Recipe apps start from a recipe and ask you to buy ingredients. They don't start from what you already own.

### 1.3 Target users

- Students and young professionals on a budget
- Busy households that want to waste less food
- Anyone who cooks at home and wants fewer "what's for dinner" decisions

### 1.4 Goals

1. Get from opening the app to a recipe suggestion in under 60 seconds.
2. Make expiry status obvious at a glance (green, amber, red rings).
3. Remind users before food expires, with recipes that use it.
4. Feel smooth and native: 60fps animations, haptics, offline pantry access.
5. Serve as a strong portfolio project: real backend depth, polished UI, documented decisions.

### 1.4a Non-goals (version 1)

- Receipt scanning and barcode scanning
- Meal planning calendar
- Shared household pantries
- Social features, payments, or subscriptions
- Medical, allergy, or food-safety guarantees (expiry dates are estimates)

### 1.5 Success measures (targets for the demo)

| Measure                                           | Target                     |
| ------------------------------------------------- | -------------------------- |
| Time from app open to first recipe suggestion     | Under 60 seconds           |
| Scan result shown after photo capture             | Typically under 10 seconds |
| Items correct or fixable in one tap after a scan  | At least 85 percent        |
| Animation frame rate on a mid-range Android phone | 60fps                      |
| Lighthouse-style checks (accessibility, contrast) | No critical failures       |

---

## 2. Scope

### 2.1 Feature list and priority

| ID  | Feature                                        | Priority |
| --- | ---------------------------------------------- | -------- |
| F1  | Sign up, log in, log out, refresh tokens       | P0       |
| F2  | Pantry list with manual add, edit, delete      | P0       |
| F3  | Fridge scan: photo to detected ingredients     | P0       |
| F4  | Review and confirm scan results                | P0       |
| F5  | Expiry estimate and expiry rings               | P0       |
| F6  | Recipe suggestions ranked by match and urgency | P0       |
| F7  | Recipe detail with "you have / you need"       | P0       |
| F8  | Save recipes                                   | P1       |
| F9  | Shopping list from missing ingredients         | P1       |
| F10 | Push notifications for expiring items          | P1       |
| F11 | Mark item as used or discarded                 | P1       |
| F12 | Offline pantry viewing and queued edits        | P1       |
| F13 | Dark mode                                      | P1       |
| F14 | Dietary preferences filter                     | P2       |
| F15 | Onboarding walkthrough with mascot             | P2       |
| F16 | Receipt scanning (v2)                          | Later    |

### 2.2 Version 1 release scope

All features F1 through F15 are required for v1. Priorities determine build order. Receipt scanning (F16) stays in v2.

---

## 3. User flows

### 3.1 First-time use

1. Open app, short onboarding (3 screens, skippable).
2. Create account (email and password).
3. Empty pantry state, prompting "Scan my fridge".
4. Grant camera permission (explain why before the system prompt).
5. Take a photo, watch the scan animation, review detected items, confirm.
6. See the pantry with expiry rings, then open Recipes.

### 3.2 Daily use

1. A push notification: "Your spinach expires tomorrow. 3 recipes use it."
2. Tap opens the Recipes tab, filtered to recipes using expiring items.
3. Open a recipe, cook it, tap "I cooked this" to mark the used ingredients.

### 3.3 After shopping

1. Open Scan, photograph new groceries or the fridge.
2. Review, confirm. New items are added with fresh expiry estimates.

---

## 4. Screens

| Screen        | Purpose                              | Key elements                                                                   |
| ------------- | ------------------------------------ | ------------------------------------------------------------------------------ |
| Onboarding    | Explain value                        | 3 slides, mascot, skip                                                         |
| Auth          | Sign up and log in                   | Email, password, validation, error messages                                    |
| Pantry (tab)  | See everything you have              | List grouped by urgency, ExpiryRing per item, badge on tab, add button         |
| Item sheet    | Edit an item                         | Name, quantity, expiry date, mark used or discarded, delete                    |
| Scan (modal)  | Capture photo                        | Camera, corner frame, laser animation, capture button, gallery option          |
| Scan review   | Confirm detections                   | Chips with confidence, tap to edit, remove, add missing, confirm               |
| Recipes (tab) | Suggestions                          | Swipe cards, match percentage, time, expiring-item highlight                   |
| Recipe detail | Cook                                 | Hero image, ingredients split into have and need, steps, "I cooked this", save |
| Saved (tab)   | Bookmarked recipes and shopping list | Two sections, check-off list                                                   |
| Profile (tab) | Settings                             | Notification time, dietary preferences, dark mode, account, delete account     |

Navigation: floating tab bar with Pantry, Recipes, Scan (center, raised), Saved, Profile. See the design system for specs and animation.

---

## 5. Functional requirements

### 5.1 Authentication

- FR-A1: Users register with email and password (minimum 8 characters).
- FR-A2: Login returns a short-lived access token and a rotating refresh token.
- FR-A3: The app refreshes the access token silently and logs out if refresh fails.
- FR-A4: Users can delete their account and all their data.

### 5.2 Pantry

- FR-P1: Users can add, edit, and delete items manually.
- FR-P2: Each item has a name, optional quantity and unit, a category, and an expiry date.
- FR-P3: The list is sorted by soonest expiry by default.
- FR-P4: Users can mark an item as used or discarded. It moves out of the active list.
- FR-P5: Pantry data is cached locally and viewable offline. Edits made offline sync when back online.

### 5.3 Scan

- FR-S1: The user can take a photo or pick one from the gallery.
- FR-S2: The app resizes the image (longest side 1280px, JPEG) before upload.
- FR-S3: The image uploads directly to object storage using a presigned URL.
- FR-S4: The backend detects ingredients and returns structured results (name, confidence, category, optional quantity).
- FR-S5: Progress and each detected item stream to the app in real time.
- FR-S6: The user reviews results, can edit, remove, or add items, then confirms. Only confirmed items enter the pantry.
- FR-S7: Low-confidence items (below 0.5) are shown as "maybe" and are not selected by default.
- FR-S8: If the scan fails, the app shows a friendly error and offers retry or manual add.
- FR-S9: Each user is limited to 10 scans per day.

### 5.4 Expiry

- FR-E1: When an item is created without an expiry, the backend sets one from a default shelf-life rule for its category or normalized name.
- FR-E2: Users can override any expiry date.
- FR-E3: Compare calendar dates in the user's timezone. Fresh means 4 or more days left, soon means 2 to 3, urgent means today or tomorrow, and expired means before today.
- FR-E4: The UI always shows days left as text next to the ring.
- FR-E5: The app displays a note that expiry dates are estimates.
- FR-E6: Keep active items past their date in a separate Expired section. Users can correct the date, mark them used or discarded, or delete them. Exclude expired items from recipe matches, expiry badges and reminders. Recompute when the local date changes, including offline.

### 5.5 Recipes

- FR-R1: The backend returns suggestions ranked by a score (see 8.3).
- FR-R2: Each suggestion shows match percentage, time, and which expiring items it uses.
- FR-R3: Recipe detail splits ingredients into "you have" and "you need".
- FR-R4: Users can save a recipe, and add missing ingredients to the shopping list.
- FR-R5: "I cooked this" prompts the user to mark used ingredients.
- FR-R6: Common staples (salt, pepper, oil, water) are treated as always available.
- FR-R7: Users can filter suggestions by dietary tags, save preferences in Profile and clear them. Tag filters still apply when "show all" is enabled.

### 5.6 Notifications

- FR-N1: Users can set a daily reminder time (default 18:00 local) or turn reminders off.
- FR-N2: At that time, if any item expires within 2 days, send one push notification summarizing it.
- FR-N3: Maximum one expiry notification per user per day.
- FR-N4: Tapping a notification opens the Recipes tab filtered to recipes using expiring items.

### 5.7 Shopping list

- FR-L1: Users can add items manually or from a recipe's missing ingredients.
- FR-L2: Items can be checked off and deleted.

---

## 6. Non-functional requirements

| Area          | Requirement                                                                                        |
| ------------- | -------------------------------------------------------------------------------------------------- |
| Performance   | App cold start under 2.5s on a mid-range device. API p95 under 300ms for non-AI endpoints.         |
| Animation     | 60fps. Only transform and opacity animated in lists. Reduced-motion supported.                     |
| Offline       | Pantry readable offline. Queued writes retried on reconnect.                                       |
| Reliability   | Scan jobs retry up to 2 times. Idempotent confirm endpoint.                                        |
| Security      | See section 11.                                                                                    |
| Accessibility | 48px touch targets, screen reader labels, 130 percent font scale, contrast checked in both themes. |
| Privacy       | Scan photos deleted from storage after 24 hours. No data sold. Account deletion removes all data.  |
| Platforms     | Android and iOS versions supported by the current Expo SDK. Android is the primary demo target.    |
| Observability | Crash reporting and error tracking on app and API. Structured API logs.                            |

---

## 7. Architecture

```
+--------------------+         HTTPS / WebSocket         +---------------------------+
|  Mobile app        | <-------------------------------> |  NestJS API               |
|  Expo + Reanimated |                                   |  Auth, Pantry, Scans,     |
|  Expo Router       |                                   |  Recipes, Notifications   |
+---------+----------+                                   +-----+-----------+---------+
          |                                                    |           |
          | presigned PUT                                      |           | vision request
          v                                                    v           v
+--------------------+                               +-----------------+  +-----------------+
|  Object storage    |  <--- read image URL -------- |  PostgreSQL     |  |  Vision model   |
|  (photos)          |                               |  (Prisma)       |  |  API            |
+--------------------+                               +-----------------+  +-----------------+
                                                             ^
            Scheduled job (hourly) -> POST /internal/jobs/expiry-check
            -> sends push through Expo Push service
```

### 7.1 Technology choices

| Layer       | Choice                                                             |
| ----------- | ------------------------------------------------------------------ |
| Mobile      | Expo (managed), TypeScript, Expo Router                            |
| Animation   | Reanimated 4, Gesture Handler, SVG                |
| Client data | TanStack Query, Zustand, AsyncStorage and SecureStore                                      |
| Styling     | NativeWind using shared design tokens                              |
| Backend     | NestJS, TypeScript                                                 |
| Database    | PostgreSQL with Prisma                                             |
| Realtime    | Socket.IO via Nest gateway                                         |
| Jobs        | In-process async jobs for v1 with persisted scan state             |
| Storage     | S3-compatible object storage (Cloudflare R2)                       |
| Push        | Expo Push notifications                                            |
| API docs    | OpenAPI (Swagger), typed client generated for the app              |
| Tests       | Jest, Supertest, React Native Testing Library                      |
| CI/CD       | GitHub Actions, EAS Build and EAS Update                           |
| Monitoring  | Sentry for app and API                                             |

### 7.2 Monorepo layout

Use npm workspaces for `apps/*` and `packages/*`. Run `npm install` from the repository root and `npm ci` in CI.

```
crisper/
  apps/
    mobile/            # Expo app
    api/               # NestJS app
  packages/
    ui/                # tokens, components (design system)
    api-client/        # generated from OpenAPI
    types/             # shared types and enums
    config/            # eslint, tsconfig presets
  Crisper-Project-Spec.md
  Crisper-Design-System.md
  .github/workflows/   # ci.yml, expiry-cron.yml
  turbo.json
  package.json         # npm workspace configuration
  package-lock.json    # shared lockfile
```

### 7.3 API modules (NestJS)

`AuthModule`, `UsersModule`, `PantryModule`, `ScansModule`, `RecipesModule`, `ShoppingModule`, `NotificationsModule`, `StorageModule`, `VisionModule`, `JobsModule`, `HealthModule`

---

## 8. Core logic

### 8.1 Scan pipeline

1. App calls `POST /scans/upload-url` and gets a presigned PUT URL plus an `imageKey`.
2. App uploads the resized photo directly to storage.
3. App calls `POST /scans` with the `imageKey`. API creates a `Scan` (status `QUEUED`) and returns `scanId`. The app joins the scan's WebSocket room.
4. Job starts (status `PROCESSING`). It generates a short-lived read URL for the image.
5. Job calls the vision model with a prompt that asks for JSON only: a list of food items with `name`, `category`, `confidence`, and optional `quantity`.
6. Job validates the JSON against a schema. If invalid, retry once with a stricter prompt.
7. Job normalizes names (lowercase, singular, synonym map such as "scallion" to "spring onion"), merges duplicates, and attaches default shelf life.
8. Job emits `scan.item` events as items are ready, then `scan.done`. Status becomes `DONE`.
9. User confirms: `POST /scans/:id/confirm` with the final list creates pantry items in one transaction. The endpoint is idempotent.
10. A cleanup job deletes the image 24 hours after upload.

Failure handling: on error, status becomes `FAILED`, `scan.failed` is emitted with a user-safe reason, and the app offers retry or manual add.

### 8.2 Default shelf-life rules (starting values, to be tuned)

| Category or item      | Default days |
| --------------------- | ------------ |
| Leafy greens          | 5            |
| Berries               | 5            |
| Tomatoes              | 7            |
| Carrots, cabbage      | 21           |
| Eggs                  | 21           |
| Milk                  | 7            |
| Hard cheese           | 30           |
| Bread                 | 5            |
| Raw chicken, raw fish | 2            |
| Cooked leftovers      | 3            |

These are general estimates for the app's reminders, not food-safety advice. The UI says so, and users can edit every date.

### 8.3 Recipe ranking (v1, tunable)

For each recipe, use only active pantry items dated today or later. If an ingredient has multiple batches, match it once using the earliest eligible date. Apply this same rule to recipe details, shopping suggestions and the cooking checklist.

- `coverage` = matched required ingredients / total required ingredients (staples ignored)
- `urgency` = average weight of matched ingredients, where urgent = 1.0, soon = 0.6, fresh = 0.2
- `missingPenalty` = min(missingCount, 5) / 5

`score = 0.6 * coverage + 0.3 * urgency - 0.1 * missingPenalty`

Rules: exclude recipes with coverage below 0.4 unless the user turns on "show all". Break ties by shorter cooking time. Match percentage shown in the UI is `coverage` as a percentage.

Ingredient matching uses the normalized name, with a synonym table and simple plural handling.

### 8.4 Expiry notifications

- A scheduled workflow calls `POST /internal/jobs/expiry-check` every hour with a secret header.
- The endpoint selects users whose local time (from stored timezone) matches their reminder hour and who have items expiring within 2 days and have not been notified today.
- For each, it builds a message such as "Your spinach expires tomorrow. 3 recipes use it." and sends it through Expo Push.
- Invalid push tokens are removed when the push service reports them.
- Scheduled runs can be delayed, so the endpoint tolerates being called late and still sends once per day.

---

## 9. Data model (Prisma, simplified)

```prisma
model User {
  id            String   @id @default(cuid())
  email         String   @unique
  passwordHash  String
  name          String?
  timezone      String   @default("UTC")
  notifyHour    Int?     @default(18)   // null = reminders off
  lastNotifiedOn DateTime?
  createdAt     DateTime @default(now())
  pantryItems   PantryItem[]
  scans         Scan[]
  savedRecipes  SavedRecipe[]
  shoppingItems ShoppingItem[]
  devices       Device[]
  refreshTokens RefreshToken[]
}

model RefreshToken {
  id        String   @id @default(cuid())
  userId    String
  tokenHash String
  expiresAt DateTime
  revokedAt DateTime?
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)
}

model Device {
  id        String @id @default(cuid())
  userId    String
  pushToken String @unique
  platform  String
  user      User   @relation(fields: [userId], references: [id], onDelete: Cascade)
}

enum ItemStatus { ACTIVE USED DISCARDED }
enum ItemSource { SCAN MANUAL RECEIPT }

model PantryItem {
  id             String     @id @default(cuid())
  userId         String
  name           String
  normalizedName String
  category       String?
  quantity       Float?
  unit           String?
  addedAt        DateTime   @default(now())
  expiresAt      DateTime
  shelfLifeDays  Int?
  status         ItemStatus @default(ACTIVE)
  source         ItemSource @default(MANUAL)
  scanId         String?
  user           User       @relation(fields: [userId], references: [id], onDelete: Cascade)
  @@index([userId, status, expiresAt])
}

enum ScanStatus { QUEUED PROCESSING DONE FAILED }

model Scan {
  id          String     @id @default(cuid())
  userId      String
  imageKey    String
  status      ScanStatus @default(QUEUED)
  result      Json?
  error       String?
  createdAt   DateTime   @default(now())
  completedAt DateTime?
  confirmedAt DateTime?
  user        User       @relation(fields: [userId], references: [id], onDelete: Cascade)
}

model Recipe {
  id          String   @id @default(cuid())
  title       String
  imageUrl    String?
  timeMinutes Int
  servings    Int      @default(2)
  steps       Json
  tags        String[]
  ingredients RecipeIngredient[]
}

model RecipeIngredient {
  id             String  @id @default(cuid())
  recipeId       String
  normalizedName String
  displayText    String
  optional       Boolean @default(false)
  isStaple       Boolean @default(false)
  recipe         Recipe  @relation(fields: [recipeId], references: [id], onDelete: Cascade)
  @@index([normalizedName])
}

model SavedRecipe {
  userId   String
  recipeId String
  savedAt  DateTime @default(now())
  @@id([userId, recipeId])
}

model ShoppingItem {
  id        String  @id @default(cuid())
  userId    String
  name      String
  recipeId  String?
  checked   Boolean @default(false)
  user      User    @relation(fields: [userId], references: [id], onDelete: Cascade)
}

model ShelfLifeRule {
  id             String @id @default(cuid())
  normalizedName String? @unique
  category       String?
  defaultDays    Int
}
```

---

## 10. API

All endpoints are JSON over HTTPS under `/v1`. Auth uses a bearer access token unless marked public.

### 10.1 REST endpoints

| Method | Path                          | Description                                                       |
| ------ | ----------------------------- | ----------------------------------------------------------------- |
| POST   | `/auth/register`              | Public. Create account, returns tokens                            |
| POST   | `/auth/login`                 | Public. Returns tokens                                            |
| POST   | `/auth/refresh`               | Public. Rotate refresh token                                      |
| POST   | `/auth/logout`                | Revoke refresh token                                              |
| GET    | `/me`                         | Current user and settings                                         |
| PATCH  | `/me`                         | Update name, timezone, reminder hour, preferences                 |
| DELETE | `/me`                         | Delete account and all data                                       |
| GET    | `/pantry`                     | List items (`status`, `sort` query)                               |
| POST   | `/pantry`                     | Add item                                                          |
| PATCH  | `/pantry/:id`                 | Edit item                                                         |
| POST   | `/pantry/:id/use`             | Mark used or discarded                                            |
| DELETE | `/pantry/:id`                 | Delete item                                                       |
| POST   | `/scans/upload-url`           | Get presigned upload URL and `imageKey`                           |
| POST   | `/scans`                      | Start a scan from `imageKey`                                      |
| GET    | `/scans/:id`                  | Scan status and results                                           |
| POST   | `/scans/:id/confirm`          | Create pantry items from the final list                           |
| GET    | `/recipes/suggestions`        | Ranked suggestions (`limit`, `cursor`, `expiringOnly`, `showAll`) |
| GET    | `/recipes/:id`                | Recipe detail with have and need split                            |
| POST   | `/recipes/:id/save`           | Save recipe                                                       |
| DELETE | `/recipes/:id/save`           | Unsave recipe                                                     |
| GET    | `/recipes/saved`              | Saved recipes                                                     |
| POST   | `/recipes/:id/cooked`         | Mark ingredients used                                             |
| GET    | `/shopping`                   | Shopping list                                                     |
| POST   | `/shopping`                   | Add item (or many from a recipe)                                  |
| PATCH  | `/shopping/:id`               | Check or rename                                                   |
| DELETE | `/shopping/:id`               | Delete item                                                       |
| POST   | `/devices`                    | Register push token                                               |
| DELETE | `/devices/:token`             | Remove push token                                                 |
| POST   | `/internal/jobs/expiry-check` | Secret header only. Runs the notification job                     |
| GET    | `/health`                     | Public health check                                               |

Conventions: cursor pagination, consistent error shape `{ code, message, details? }`, request validation with DTOs, OpenAPI generated from the code.

### 10.2 WebSocket events (namespace `/scans`)

| Event           | Direction        | Payload                                |
| --------------- | ---------------- | -------------------------------------- |
| `scan.join`     | Client to server | `{ scanId }` (server checks ownership) |
| `scan.progress` | Server to client | `{ scanId, stage, percent }`           |
| `scan.item`     | Server to client | `{ scanId, item }`                     |
| `scan.done`     | Server to client | `{ scanId, items }`                    |
| `scan.failed`   | Server to client | `{ scanId, reason }`                   |

Fallback: if the socket drops, the app polls `GET /scans/:id` every 2 seconds.

---

## 11. Security and privacy

- Use Crisper's native email and password form. The API authenticates with Neon and verifies the signed identity before issuing a Crisper session. Development-only local accounts use salted scrypt hashes.
- Access tokens expire in 15 minutes. Refresh tokens last 30 days, are rotated on use, and stored hashed.
- Rate limits: auth endpoints (for example 5 per minute per IP), scans (10 per user per day), general API (per-user limit).
- Presigned upload URLs expire in 5 minutes and restrict content type and maximum size (5 MB).
- All inputs validated. Users can only access their own data (checked on every query).
- Secrets only in environment variables, never in the repo. The internal job endpoint requires a secret header.
- Scan photos are deleted after 24 hours. Logs never contain tokens or image URLs.
- Account deletion removes the user's data and stored images.
- Use only recipes you wrote yourself or that come from a source whose license allows it. Do not copy recipes from websites or cookbooks.

---

## 12. Design and animation

Follow `Crisper-Design-System.md`:

- Tokens for color, type, spacing, radius, motion, springs
- Floating tab bar with raised Scan button
- Signature `ExpiryRing`
- Animation catalog (section 5A), including the scan choreography and reduced-motion rules

Rule: no hardcoded colors, durations, or spacings in screens. Everything comes from tokens.

---

## 13. Deployment (free tiers only)

The v1 budget is $0. Use free plans with paid upgrades and automatic credit purchases disabled. For metered services, enforce shared usage limits before making requests. If spending cannot be bounded, keep the integration disabled and use a local alternative. When scans run out, explain the limit and offer manual entry. Never silently substitute demo results for a real scan.

| Part                      | Service                                                        |
| ------------------------- | -------------------------------------------------------------- |
| API                       | Render free web service (sleeps when idle)                     |
| Database                  | Neon free plan                                                 |
| Photos                    | Cloudflare R2 Standard within free limits, local storage for development |
| Scheduled job             | GitHub Actions workflow (hourly)                               |
| Mobile builds and updates | EAS free plan, Android APK for demos                           |

Notes:

- The free API sleeps when idle and takes about a minute to wake. Show a friendly loading state and warm the server before demos.
- The hourly GitHub Actions workflow calls the internal expiry endpoint, which also wakes the server.
- Free limits change. Check each provider's pricing page before relying on it.
- Environments: `local`, `production`. Use separate secrets for each.

---

## 14. Testing

| Level         | What                                                                                                 | Tools                        |
| ------------- | ---------------------------------------------------------------------------------------------------- | ---------------------------- |
| Unit          | Shelf-life rules, name normalization, recipe scoring, expiry state                                   | Jest                         |
| API e2e       | Auth flow, pantry CRUD, scan flow with a mocked vision provider, ownership checks                    | Jest, Supertest              |
| Component     | Button, ExpiryRing, FloatingTabBar, IngredientChip                                                   | React Native Testing Library |
| Manual device | Camera permission paths, push on a real device, offline, dark mode, reduced motion, 130 percent font | Checklist                    |
| CI            | Lint, typecheck, unit, e2e on every pull request                                                     | GitHub Actions               |

The vision provider sits behind an interface so tests and the demo mode can use a fake provider with canned results.

---

## 15. Milestones (about 4 weeks)

### Week 1: Foundation

- Monorepo, linting, CI, tokens package
- Auth (API and app), Prisma schema, migrations, seed data
- Pantry CRUD (API and app), basic Pantry screen
- Floating tab bar (static)

Done when: you can register, log in, add and edit pantry items on a phone against the deployed or local API.

### Week 2: Scan

- Presigned upload, scan model, vision provider with fake and real implementations
- WebSocket progress, scan screen with laser and detection animations
- Review screen, confirm endpoint, shelf-life defaults
- ExpiryRing component

Done when: photographing a fridge produces reviewed items in the pantry with correct rings.

### Week 3: Recipes and alerts

- Recipe seed data (around 60 original recipes), dietary tags and filters, ranking logic with tests
- Swipe cards, recipe detail, save, shopping list
- Push registration, expiry-check endpoint, GitHub Actions cron
- "I cooked this" flow

Done when: a user gets a notification that opens a recipe list using expiring items.

### Week 4: Polish and release

- Animation pass (shared element, haptics, tab pill, stagger), dark mode, empty states, skeletons
- Offline pantry and queued edits, skippable mascot onboarding, error states, accessibility pass
- Performance profiling on a mid-range Android phone
- Free-tier deployment, EAS Android build, README, demo video, architecture diagram

Done when: the checklist in section 17 is complete.

---

## 16. Risks and mitigations

| Risk                                          | Impact                    | Mitigation                                                             |
| --------------------------------------------- | ------------------------- | ---------------------------------------------------------------------- |
| Vision accuracy is imperfect                  | Wrong items in the pantry | Review screen, confidence labels, easy editing, manual add             |
| Vision API costs money                        | Budget overrun            | Daily scan limits, image downscaling, caching, fake provider for demos |
| Free API sleeps                               | Slow first request        | Loading state with mascot, warm-up before demos, hourly cron ping      |
| Free-tier limits change                       | Deployment breaks         | Keep config portable, document alternatives                            |
| Expiry estimates are wrong                    | Users distrust the app    | Show as estimates, editable, conservative defaults                     |
| Recipe content licensing                      | Legal issues              | Write original recipes or use a properly licensed source               |
| iOS install requires a paid developer account | Cannot demo on iPhone     | Target Android APK for the demo, mention iOS as future work            |
| Scope creep                                   | Unfinished project        | Complete F1 through F15 and defer new features to v2                   |

---

## 17. Portfolio deliverables checklist

- [ ] Public GitHub repo with a clear README and setup steps
- [ ] 30-second demo video or GIF at the top of the README
- [ ] Android APK or install link, with a seeded demo account
- [ ] Architecture diagram and a short case study (decisions and trade-offs)
- [ ] OpenAPI docs reachable from the deployed API
- [ ] CI badge, passing tests
- [ ] Component gallery screen in the app (light and dark)
- [ ] Screenshots of key screens
- [ ] A short "what I would do next" list (receipt scanning, barcode scanning, shared households)

---

## 18. Assumptions and open questions

- The app name is Crisper.
- Groq handles photo recognition on its free plan. Check the project-wide quota before every attempt. Demo results are explicitly labelled.
- Recipe source: plan on around 60 original recipes seeded in the database.
- Units: metric and imperial handling is minimal in v1, quantities are informational.
- Languages: English only in v1.
- Dietary preferences use recipe tags in v1. The app makes no allergy guarantees.
