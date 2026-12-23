# Crisper

[![Checks](https://github.com/ThawLinnHtet/Crisper/actions/workflows/ci.yml/badge.svg)](https://github.com/ThawLinnHtet/Crisper/actions/workflows/ci.yml)

Crisper helps you decide what to cook with the groceries you already have. Review a fridge scan, correct the ingredients, and see recipes that use the items expiring soonest.

[![Light pantry, recipe suggestions and dark pantry](docs/screens/overview.png)](docs/screens/gallery.png)

[View all 12 screens](docs/screens/gallery.png) · [Individual captures](docs/screens/) · [Motion checks](docs/motion.md) · [Project spec](Crisper-Project-Spec.md) · [Design system](Crisper-Design-System.md)

The screenshots show the Expo web preview at 390 × 844 with sample data. Open `docs/screens/index.html` locally for a clickable gallery. The sign-in screen shows local development mode.

Recipe cards, saved items and details use bundled [food photographs](docs/recipe-photos.md). These are serving examples. Ingredients and garnishes may differ from the recipe. The tomato mascot uses local SVG shapes. Reanimated drives the scan, recipe cards, draggable sheets, expiry rings and floating tabs. The app follows the device’s reduced motion setting. Profile controls haptics separately.

## Run locally

Use Node.js 22.19+ on the 22.x line or Node.js 24.3+ on the 24.x line, npm, and a fresh PostgreSQL database. Crisper uses Expo SDK 58 and React Native 0.88. Run the commands from the repository root.

1. Run `npm ci`.
2. Copy `apps/api/.env.example` to `apps/api/.env`. Set `DATABASE_URL` to your local database and set a random `JOB_SECRET`. Keep `AUTH_MODE=local` and `VISION_PROVIDER=demo` for a zero-cost demo.
3. Run `npm run db` to generate Prisma Client and apply migrations, then `npm run seed` to load 60 recipes.
4. Run `npm run api`. Check [health](http://127.0.0.1:3000/v1/health) and [API docs](http://127.0.0.1:3000/docs).
5. In another terminal, run `npm run mobile` and launch a development build, or follow the Expo Go steps below. The Android emulator defaults to `http://10.0.2.2:3000/v1`. For a physical phone, point `EXPO_PUBLIC_API_URL` in `apps/mobile/.env` at a reachable HTTPS address ending in `/v1`. The API binds to loopback unless `HOST` is set.
6. Create an account and add eggs, spinach and tomatoes. Open Recipes to try the spinach omelette. A demo scan returns fixed sample detections. Only selected items enter the pantry after confirmation.

Use non-sensitive images during development. Review food names and counts before saving. Uncertain matches and merged duplicates start unchecked. An explicit expiry or use-by date in year-month-day order can appear as a suggestion. Verify it against the label in the editor before accepting it.

Missing dates stay unknown until you enter one. Undated ingredients still count toward recipe matches, but do not trigger expiry reminders or badges. Older dates may be estimates. Migration `0002_optional_expiry` preserves them because the original records do not distinguish estimates from dates you entered. Apply the migration and update the API before using the new mobile client. Dietary filters use recipe tags and do not guarantee allergy safety.

### Expo Go on a phone

Use [Expo Go for SDK 58](https://expo.dev/go) and connect both devices to the same Wi-Fi. Start Metro with `npm run mobile -- --go --lan --port 8082 --clear` and scan the new QR code. Keep that terminal open. In-app email/password sign-in works in Expo Go for both local and Neon Auth modes. Push reminders require a native build.

If a VPN or virtual adapter changes the address on Windows, run the following in PowerShell. Adjust the adapter name if necessary.

```powershell
$env:REACT_NATIVE_PACKAGER_HOSTNAME = (Get-NetIPAddress -InterfaceAlias 'Wi-Fi' -AddressFamily IPv4 | Select-Object -First 1).IPAddress
npm run mobile -- --go --lan --port 8082
```

If the phone cannot reach Metro on Wi-Fi, open a new terminal, sign in with `npx expo login` and run `npm run mobile -- --go --tunnel`. The [Expo tunnel](https://docs.expo.dev/troubleshooting/development-server-connection/) serves the app bundle. The phone still needs a separate connection to the Crisper API.

## Architecture

```mermaid
flowchart LR
  Phone[Expo and NativeWind] -->|REST and Socket.IO| API[NestJS]
  API -->|Email/password & JWKS| Auth[Neon managed Auth]
  API -->|Prisma| DB[(PostgreSQL)]
  Phone -->|Optional signed upload| R2[Private R2 bucket]
  API -->|Photo or short-lived URL| Vision[Groq vision]
  Cron[GitHub Actions] -->|Hourly check| API
  API --> Expo[Expo Push]
  Expo --> Phone
```

- **Pantry** uses a per-account cache with queued writes. A stable item ID helps prevent duplicate creates on reconnect. The app uses AsyncStorage for the cache and SecureStore for native session credentials.
- **Recipes** use normalized ingredient names, coverage, urgency, and a penalty for missing ingredients. Expired batches stay visible in a separate pantry section and never count toward a match.
- **Scans** accept one JPEG up to 5 MB. The default path keeps the upload in memory temporarily. The server validates detections, sends progress over Socket.IO and accepts confirmation once in a database transaction. The phone polls if it misses an event.
- **Sign-in** uses Crisper's native email/password screen in both local and managed Neon modes. In `AUTH_MODE=neon`, the API delegates credential verification to Neon Managed Auth, verifies the returned JWT against Neon's JWKS, and issues a rotating Crisper session. Run one API instance while scan jobs are held in memory.

## Optional live integrations

Keep keys in the API environment. Never put service credentials in Expo public variables. Only enable free plans with a hard spending limit. The local demo needs no cloud credentials.

| Integration | Setup and verification |
| --- | --- |
| [Neon managed Auth](https://neon.com/docs/auth/overview) | Use an isolated test branch with Auth enabled, configure its database URL, `NEON_AUTH_BASE_URL` and `NEON_AUTH_JWKS_URL`, and trust the API origin. Set `AUTH_MODE=neon`. Verify sign-up, email verification if enabled, sign-in, restart, logout and account deletion on the same test branch. Production mode requires Neon. |
| [Groq vision](https://console.groq.com/docs/vision) | Set `VISION_PROVIDER=groq` and `GROQ_API_KEY` on a free account. Check the model in `GROQ_MODEL` against your account's available vision models. The app limits scan starts per user and caps total Groq attempts at 40 per UTC day. Provider token limits can stop scanning earlier. |
| [Cloudflare R2](https://developers.cloudflare.com/r2/pricing/) | Optional. Leave disabled to avoid metered storage. If enabled, set the four R2 variables, use a private bucket, configure a one-day expiry policy, and enable the cleanup job. |
| Expiry reminders | Configure EAS project ID and Android push credentials in a development build. Set the repository variable `CRISPER_API_URL` to the HTTPS API base ending in `/v1` and repository secret `JOB_SECRET` to match the API. The scheduled workflow skips unconfigured deployments. Test push delivery and opening filtered recipes on a real device. |

## Deploy the API on Render

The demo API runs on Render’s free plan. Check [service health](https://crisper-api.onrender.com/v1/health) or browse the [OpenAPI docs](https://crisper-api.onrender.com/docs). The first request after inactivity may take about a minute.

Use [render.yaml](render.yaml) with a free workspace without a payment method. The service uses the existing migrated Neon database. For a new database, run the migration and recipe seed steps above first. Supply the five values marked `sync: false` in Render from the API environment. Keep provider keys out of the mobile app. Deploy manually after CI passes.

Check `/v1/health`, `/v1/auth/mode` and `/docs` on the service URL. Add the exact HTTPS origin to Neon Auth’s trusted domains. Set `EXPO_PUBLIC_API_URL` in `apps/mobile/.env` to the service URL ending in `/v1` and restart Metro. Expo Go can use the same in-app sign-in screen.

## Private Android testing

The EAS `preview` profile builds a signed APK using the deployed API. This profile disables remote reminders. In Firebase App Distribution, use the Android app with package `app.crisper.mobile`. Keep the signing key and increase the Android version code for updates.

1. Under **Testers & Groups**, enable **Restrict invitation acceptance to recipient's email**. Use individual tester addresses or a private group. Avoid self-enrollment links.
2. Upload the signed APK under **Releases**. Leave recipients empty to stage it without sending invitations. When ready, select the testers and distribute the release.
3. Testers accept with their invited Google account, install the APK, then use Crisper's separate email/password sign-in. Firebase does not manage Crisper accounts or prevent copying an installed APK.

For optional server-side restrictions, configure Neon email verification first. Check that testers can complete verification and that Neon returns a signed `emailVerified: true` claim. The 1.0.1 APK has no code-entry screen, so a code-only verification flow needs a separate verification step before enabling this policy.

Set `CRISPER_INVITED_EMAILS` on the API to the comma-separated addresses, including the owner's address, and redeploy. Keep the list outside Git. An unset variable keeps normal access. An explicitly empty value denies everyone. Switching into private mode requires a fresh sign-in. Remove an address from both Firebase and the API list to stop future downloads and API requests. Previously downloaded files and offline pantry data remain on the device.

## English and Myanmar

Choose **English** or **မြန်မာ** on the welcome screen or in **Profile → Language**. The choice applies on this phone, including local expiry and date review reminders. Typed names and original receipt text stay intact. Crisper matches common Myanmar and English ingredient names across the pantry, recipes and shopping list.

Open **Recipes → Myanmar** for 20 local dishes. All 80 recipes include cooking instructions in both languages. The weekly planner can search either language. [Photo credits and licenses](docs/recipe-photos.md) cover the serving examples.

Check scan results against the original package. Myanmar numerals and units such as ပိဿာ and ကျပ်သား are supported. The weekly plan uses 1 viss = 100 ticals ≈ 1,632.93 g ([DICA measurement table](https://www.dica.gov.mm/sites/dica.gov.mm/files/news-files/report_on_rsios_for_printing_20190215_english.pdf#page=4)). Currency and purchase dates do not count as pack sizes or expiry dates. Leave uncertain dates blank.

## Pantry, recipes and insights

- The pantry keeps pending changes on the device for the signed-in account. It retries on reconnect, when the app returns to the foreground and with increasing delays while the app is active. A rejected entry can be retried or restored from the server. Other entries keep syncing.
- Recipe collections use your last synced ingredients and dietary preferences. **Cook now** matches names and assumes the usual staples. Check quantities before cooking. **Almost ready** needs one or two more ingredients. Saved recipes influence ranking. Choose a swap in recipe details to leave a missing ingredient off the shopping list and include the replacement in the cooking checklist.
- Open **Pantry → Insights** to compare the last 7 or 30 days with the preceding period. Tap a bar for totals. Each pantry entry marked used or discarded counts once. Deletions and active items are excluded. Used entries from before migration `0003_pantry_outcomes` count toward lifetime milestones only. Apply this migration before deploying the updated API.

## Local reminders, barcodes and shopping

- **Pantry → Review dates** lists batches with no expiry date. Choose one, then enter a date, tap **Today** or **Tomorrow**, or use **Scan expiry date**. Frame one printed EXP or Use By line with its four-digit year. This scan shares the photo quota and sends the image to Crisper and Groq. It can read a date without a product name. Check the package and tap **Use this date**, then **Save date**. Ambiguous dates, manufacture dates and best-before dates are excluded. Scanning alone never changes stock.
- **Pantry → Expiry calendar** covers today and the following 13 days. Tap a day to see batches, change a date or open a rescue recipe. Recipes use the earliest eligible batch and respect dietary preferences. **Recipes → Use first** prioritizes the earliest dates from today through the next three days. If another device changes a date while you are offline, review the pending change in the pantry. Choose **Use server version** to discard your pending edits to that item, then edit it again if needed.
- **Profile → Missing date review** is optional and independent of expiry alerts. When undated items exist, the signed Android preview schedules the next four Sundays at 10 AM local time. Opening the app refreshes the schedule. Tapping the alert opens the missing-date list. Clearing the last missing date cancels the remaining reviews on this device. Android may delay delivery.

- In the signed Android preview, enable **Profile → Expiry reminders** and enter a local 24-hour time. This is a per-device preference. The preview schedules one local alert per eligible day for items expiring in 0–2 days. The nearest 50 alert days are scheduled on the phone. Reopening Crisper updates the schedule after account, pantry or time zone changes. Android may delay delivery. Tap an alert to open **Recipes → Use first**. Remote push remains disabled in this build.
- **Scan → Barcode** reads EAN-8, EAN-13 and UPC-A or accepts a typed number. The device looks up the code directly in [Open Food Facts](https://world.openfoodfacts.org/) and keeps up to 50 successful results in memory. Review names and pack sizes before saving. Product data © Open Food Facts contributors, [ODbL](https://opendatacommons.org/licenses/odbl/1-0/). Expiry dates are entered separately.
- **Saved → Shopping** groups items by aisle, with checked items in the basket. Re-adding a checked item reopens it. Names use a limited set of spelling and plural matches. Existing duplicates are left intact.

## Restocking, package labels and guided cooking

- **Scan → Photo** checks a small thumbnail on your phone for darkness and low detail. Retake before uploading or continue. Tap **+ Shelf** in review to include up to three photos in a single save. Each upload uses one scan. Switch shelves to check selected items, up to 50 total. Repeats in your cached pantry or earlier photos start unchecked. Selecting a repeat creates another batch.
- Tap a suggested alternative or edit a name. Crisper remembers up to 60 confirmed name corrections per account on this device, without photos, amounts or dates. Suggestions never silently replace a detection. Deleting the account clears its corrections on the current device.

- In **Scan → Receipt**, cover personal and payment information before photographing up to 40 grocery lines at a time. The image goes to the API and Groq using the same daily limits as fridge and package scans. The review starts with purchases unchecked. Verify names and amounts, add any missed lines and select what to save. Purchase dates never set pantry expiry dates.

- In **Saved → Shopping**, check off purchases, tap **Add to pantry**, and review up to 50 entries at once. Tap a name to exclude it or **Edit** to set the quantity, unit and date. Each purchase becomes a separate pantry entry. If the basket changed on another device, refresh the list and review it again.
- In **Scan → Label**, photograph one package up close. Check the reported product text and net amount against the package. Crisper recognizes Myanmar digits and selected local food names. Ambiguous dates stay blank. Review and select each match before saving. Use **Photo** for a shelf and **Barcode** for a product code.
- In a recipe, select any swaps before **Start cooking**. Tick off prep ingredients and move through the steps. The timer uses the duration in the instruction when recognized. Otherwise it offers a five-minute preset. Allow notifications for local timer alerts when the phone locks or you switch apps. Android may delay alerts. Changing steps, closing the recipe, pausing or resetting cancels the scheduled alert. With notifications off, keep the step visible for the in-app countdown.
- **Finish cooking** and **I cooked this** both open the pantry review when ingredients match. Enter how much you used in the displayed unit or deselect an entry to keep it unchanged. Entries without recorded quantities can only be marked used in full. Only completed entries count toward Insights. Restocking and cooking updates require a connection.

## Weekly planning and recommendations

Open **Pantry → Plan this week**. Choose a day and a meal, search for a dish, or preview **Suggest open meals**. The planner starts with today and covers seven days at a time. Suggestions keep existing choices and avoid repeats within the week. They respect dietary filters and use the last synced pantry. They skip matches that expire before the planned day. Check quantities and unknown dates because planning does not reserve stock.

The pantry highlights the scheduled meal for the current time of day. Otherwise it recommends a recipe using pantry coverage, approaching expiry dates, saved dishes, preparation time and cooking history. Recipes cooked recently get a short break. Finishing a dish records it after the pantry update succeeds or when you explicitly finish without changes.

Apply Prisma migration `0004_meal_book` before deploying the API. Current and future plans and up to 60 recent cooking records sync to the signed-in account. Existing plans upload from the phone when it connects. Offline edits stay on the device until sync succeeds. Refresh the pantry to retry. If two phones change the same slot, open the planner and choose a version. Account deletion removes the cloud record and the current device’s local copy.

**Pantry → Plan this week → Shop this week** lets you choose 1–8 servings per meal, initially two. Each of the 60 recipes has a measured base ingredient. Crisper combines those amounts, uses the earliest expiring eligible pantry batches first and shows what’s left to buy. For example, two pasta dinners for two need 360 g. With 0.25 kg available, the list suggests 110 g. Previewing the list leaves your pantry unchanged.

**Check amounts** highlights flexible portions and pantry amounts that can’t be compared, such as a loaf versus slices. Review those yourself. Unavailable recipes, dietary exclusions, assumed staples and items already listed or checked are skipped. Changing servings affects this shopping preview only. Saved quantities stay on the shopping list until removed or restocked. Check what you actually bought in **Add to pantry** before saving. Apply migration `0005_shopping_amounts` before deploying the API.

## Android preview updates

Install the signed 1.0.4 APK (version code 5) or a later compatible build from Firebase App Distribution. Earlier APKs cannot receive EAS Update. A cold start checks for compatible updates in the background and immediately opens the cached or embedded version. After downloading an update, close and reopen the app. The first update adds **Profile → App updates** for manual checks and displays the first eight characters of the installed update ID on the preview sign-in screen.

To release a tested JavaScript, styling or asset change, run these commands from the repository root with the Crisper Expo account signed in. The second command publishes to Android testers on the `preview` channel.

```sh
npm run typecheck -w @crisper/mobile
npm run update:preview -w @crisper/mobile -- --message "Describe the change"
```

- Keep Expo's project-scoped `preview` environment aligned with [the build profile](apps/mobile/eas.json). This includes `EXPO_PUBLIC_API_URL=https://crisper-api.onrender.com/v1` and `EXPO_PUBLIC_DISABLE_PUSH=1`. Public variables are visible to clients. Keep credentials on the server.
- The runtime follows `expo.version`. Keep it unchanged for compatible updates. For native dependencies, Expo SDK upgrades, permissions or native configuration changes, bump the app version and Android version code, then build and distribute another signed APK.
- Verify the new update ID on a preview device. If a release fails, republish a known-good update for the same runtime or roll back to the embedded version in Expo. Firebase manages APK invitations. Anyone with a compatible installed build may receive channel updates.

## Verification and release status

Run `npm run build`, `npm run typecheck`, `npm test`, and `npm run bundle -w @crisper/mobile`. Integration tests require the migrated, seeded local database and local/demo settings. CI creates an isolated PostgreSQL service. The managed Auth test signs fixtures with a temporary local issuer.

A signed Android preview is available through Firebase App Distribution. A live API check used a disposable Neon account to verify sign-up, sign-in, refresh and account deletion. Groq identified tomatoes in a synthetic image, and confirming the scan saved the result to the pantry. Physical device sign-in, recognition accuracy on real fridge photos, optional R2 storage, device notifications and physical-device performance still need verification. The demo video is pending.
