# My Spents

**Track. Understand. Save.**

My Spents is a mobile-first personal finance app for Android and iOS, built with React Native (Expo), TypeScript and Supabase. It records daily expenses, shows where money goes through real charts and insights, keeps money lent and received separate from expenses, and exports real transaction data as CSV or Excel.

The default theme is light: lavender-white background (`#F8F7FC`), white cards, purple accents (`#6D28D9` / `#7C3AED`).

> The app ships without dummy data. A new account shows zero totals and helpful empty states until the user records a transaction.

## Features

- **Accounts:** welcome, register, login (email and password, or Google), logout, forgot password, and password reset. Sessions persist in SecureStore on Android/iOS (AsyncStorage on web).
- **Home dashboard:** monthly spending, today's spending, transaction count, average daily spend, previous month, difference and trend, recent transactions, quick actions, and four charts (monthly trend, daily trend, category donut, month comparison). All values react to added, edited or deleted records.
- **Add / edit expense:** name, amount, category (with icons), date, currency, payment method and notes. Validation blocks empty, zero, negative, malformed and too-large values. Delete asks for confirmation.
- **Transactions:** search by name, filter by category, date range, payment method and currency, sort newest/oldest/highest/lowest, group by day or month, and see totals per day, month and filter. Multi-currency totals stay separate.
- **Analytics:** date range presets plus a custom range, per-currency view, interactive category donut with a transaction drill-down, monthly bar chart, daily spending bar chart, month comparison, highest-spending day, and insights generated only from real records.
- **Money lent & received:** loans with person, amount, currency, dates and notes; partial and full repayments; automatic outstanding balance, status and overdue indicators; repayment history with edit and delete. Loans and repayments never enter expense analytics.
- **Monthly reports:** choose any month and currency, view total, daily breakdown, category breakdown, transaction count, average daily spend, highest expense, previous month comparison and trend, then export that month or a single currency.
- **Currencies:** INR (₹) default, 25+ currencies, symbols shown correctly. Original currency is stored on every expense and loan. No exchange-rate conversion and no combined cross-currency totals.
- **Categories:** manage the 13 default categories (rename, icon, color) and add custom ones. Renames update existing expenses atomically; used or default categories cannot be deleted.
- **Settings:** profile, change password, default currency, theme (Lavender, Mist, Rose), notification preferences, category management, all-data CSV/Excel export, and logout.

## Tech stack

| Layer | Choice |
| --- | --- |
| App | Expo SDK 58, React Native 0.88, React 19, TypeScript 6 |
| Navigation | Expo Router (file-based, tabs + stack) |
| Backend | Supabase Auth + Postgres + Row Level Security |
| Server data | TanStack Query (React Query) with cache invalidation on every change |
| Sessions | `expo-secure-store` chunked adapter (native), AsyncStorage (web) |
| Charts | Custom SVG charts on `react-native-svg` |
| Export | CSV (UTF-8 BOM) and real `.xlsx` workbooks via SheetJS (`xlsx`) |
| Fonts | Manrope via `@expo-google-fonts/manrope` |

## 1. Set up Supabase (required)

The app needs a real Supabase project. Without keys it shows a branded setup screen and never fakes data.

1. Create a project at [supabase.com](https://supabase.com).
2. Open **SQL Editor → New query**, paste the full contents of
   [`supabase/migrations/20261220000000_init_myspents.sql`](supabase/migrations/20261220000000_init_myspents.sql) and run it.
   - It is safe to run again: tables use `IF NOT EXISTS`, functions use `CREATE OR REPLACE`, and every policy/trigger is dropped before being recreated.
   - Alternatively, with the Supabase CLI linked to your project: `supabase db push`.
   - This creates `profiles`, `categories`, `expenses`, `lending_records`, `repayments`, all indexes, triggers, category functions and RLS policies, and seeds default categories.
3. In **Authentication → URL Configuration**:
   - **Site URL:** your web URL (or `http://localhost:8081` for local development).
   - **Redirect URLs:** add each URL you will use:
     - `myspents://reset-password` (installed Android/iOS app password reset)
     - `myspents://` (native email confirmation / deep links)
     - `http://localhost:8081/reset-password` (local web build)
     - `<your-production-web-origin>/reset-password` (if you host the web export)
     - For Expo Go development only: `exp://**` (or the exact `exp://<lan-ip>:8081` URL shown by Expo).
   - Make sure **Email** sign-in is enabled under **Authentication → Providers**.
   - **Confirm email:** you may disable it for quick local testing (signup logs in immediately). For production, enable it and keep the native/web redirect URLs above. Signup confirmation and recovery links are exchanged automatically.
4. In **Project Settings → API**, copy the project URL and the **publishable** key (or the legacy `anon` key).
   - Never put the `service_role` key in this app.
5. Create `.env` from `.env.example` and fill in the values:

```env
EXPO_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_your_key
# or, for older projects:
# EXPO_PUBLIC_SUPABASE_ANON_KEY=your_anon_key
```

6. Restart Expo after changing `.env`.

### Google login (optional)

The login page has a **Continue with Google** button. It needs a Google OAuth client and one setting in Supabase:

1. Open [Google Cloud Console](https://console.cloud.google.com/) → **APIs & Services → OAuth consent screen**. Choose **External**. Fill it in so Google shows **My Spents** instead of the Supabase project URL:
   - **App name:** My Spents (this replaces the `bpcteygbvqhjtrmljwvh.supabase.co` text on the account picker).
   - **User support email:** your email.
   - **App logo:** a square PNG, at least 120×120 px (use the green wallet logo).
   - **Application home page:** `https://my-spents.expo.app` (or your own site).
   - **Privacy policy link** and **Terms of service link:** your pages (or the app's privacy page).
   - **Authorized domains:** add the domain you verified (see below) and save.
   - Add your own account under **Test users** while the app is in testing.
2. Verify your domain with Google first (free): open [Google Search Console](https://search.google.com/search-console), add your site as a URL-prefix property, verify it (HTML file or DNS), then add the same domain to **Authorized domains** above. Until the domain is verified, Google keeps showing the Supabase URL.
3. Publish the app: on the consent screen, click **Publish App** so the branding is visible to everyone, not just test users.
4. Go to **Credentials → Create credentials → OAuth client ID**. Choose **Web application**. Add these values:
   - **Authorized JavaScript origins:** `https://my-spents.expo.app` and `http://localhost:8081` (and your own web URL, if different).
   - **Authorized redirect URI:** `https://<your-project-ref>.supabase.co/auth/v1/callback` (for this project: `https://bpcteygbvqhjtrmljwvh.supabase.co/auth/v1/callback`).
5. Copy the **Client ID** and **Client secret**.
6. In Supabase Dashboard → **Authentication → Providers → Google**, turn on **Enable sign in with Google**, paste the Client ID and Client secret, and save.
7. In **Authentication → URL Configuration → Redirect URLs**, make sure these are listed:
   - `https://my-spents.expo.app` (web)
   - `myspents://**` (installed Android/iOS app; this also covers `myspents://reset-password` and email links)

Google login opens the Google account picker in the browser. On a phone, the browser then returns to the app and the session starts. A new Google user gets an empty account with the default categories, like a normal signup.

### Native Google Sign-In on Android/iOS (no browser)

The phone app can sign in with the native Google account picker and an ID token. This avoids the Supabase URL on the account picker. It needs extra Google OAuth clients and a new APK build (OTA cannot add native code).

1. In Google Cloud Console → **Credentials**, create these clients in the same project:
   - **Android** client: package name `com.myspents.app` and the SHA-1 of every key that signs the app (debug keystore, EAS upload/release keystore, and the Google Play app signing key). One Android client per signing key.
   - **iOS** client: bundle ID `com.myspents.app` (only if you build iOS).
   Keep the existing **Web application** client. Its client ID is the value used in code.
2. Add all client IDs to Supabase → **Authentication → Providers → Google → Authorized Client IDs** (web client first), and keep the web client ID + secret in the main fields. Turn on **Skip nonce check** for iOS if you ship iOS.
3. Set `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` to the Web client ID in `.env` (already done in this project) and in `eas.json` (already done). For EAS builds, the value is also read from `eas.json` `env`.
4. Rebuild the app: `eas build -p android --profile preview`. OTA updates alone cannot enable native sign-in.

If `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` is not set, the phone falls back to the browser OAuth flow.

### Password reset on a phone

- **Installed app / development build:** the reset email opens `myspents://reset-password?code=...`; the app exchanges the code and opens the reset screen. `myspents://reset-password` must be in Supabase's Redirect URLs.
- **Expo Go:** custom app schemes cannot return to Expo Go. For Expo Go development use the `exp://` redirect URL and reset in the same session/browser context, or test the reset flow in a development build. If an expired or invalid link is opened, the reset screen explains the problem and offers a fresh link request.

## 2. Run the app

Requirements: Node 20+ (Node 22 LTS recommended), npm, and either Expo Go on a phone or an Android/iOS development build.

```bash
npm install
npm start          # scan the QR code with Expo Go / development build
npm run android    # open on a connected Android emulator/device
npm run ios        # open on an iOS simulator (macOS)
npm run web        # run the web version in a browser
```

The root route shows the welcome/login flow when signed out and the five-tab app when signed in.

## 3. Checks and tests

```bash
npm run typecheck    # TypeScript, noEmit
npm run test         # Bun test: 73 logic tests (analytics, currencies, lending, exports, dates, formatting)
npm run verify:db    # Bun + PGlite: runs the real migration and 144 database checks
npx expo install --check
npx expo-doctor
```

`verify:db` uses an in-memory PostgreSQL (PGlite) with a small `auth` stand-in. It never touches a real project. It checks:

- migration applies cleanly, all five tables exist, RLS is on, 19 ownership policies exist;
- signup trigger creates a profile and 13 default categories;
- RLS prevents reading, updating, deleting or forging another user's expenses, profiles, categories, loans and repayments;
- loans derive outstanding amount and status server-side; overpayment, zero-value and invalid records are rejected; edits/deletes recalculate balances;
- deleting a lending record or an auth user cascades correctly;
- category renames update expenses; duplicate names, invalid fields, default-category deletion and deleting used categories are blocked.

Bun is only needed for the test and database verification scripts (`npm install -g bun` or use the bundled Bun). The app itself runs on Node.

## 4. Build Android and iOS installs

`app.json` already defines the bundle identifiers (`com.myspents.app`), app name, scheme, icons, splash screen and permissions-free config. `eas.json` defines three profiles:
`development` (dev client, APK), `preview` (internal APK; iOS simulator build), `production` (Android app bundle; iOS App Store build).

```bash
npm install -g eas-cli
eas login
eas init                      # links the project and writes the EAS projectId
eas build -p android --profile preview     # installable APK
eas build -p android --profile production  # AAB for Google Play
eas build -p ios --profile production      # IPA (requires Apple Developer account)
```

- EAS builds do not rely on your local `.env` file (it is gitignored). Add `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` as EAS environment variables (Expo dashboard → Environment variables, or `eas env:create`) for the build profiles you use. Only the publishable key is needed in the app.
- Android local build: `npx expo prebuild --platform android` then open `android/` in Android Studio (or `cd android && ./gradlew assembleRelease`). Requires JDK 17+ and the Android SDK.
- iOS builds require macOS with Xcode for local builds.
- Re-run `eas init` only if you have not linked the project yet. `projectId` was intentionally left out of `app.json` so you can link your own EAS account.

### Web export

```bash
npm run export:web   # outputs the single-page export to dist/
```

Serve `dist/` with an SPA fallback to `index.html` so `/reset-password` resolves. Add the deployed origin's `/reset-password` URL to Supabase Redirect URLs.

## 5. Security and data reliability

- **Row Level Security** is enabled on all five tables. Every policy ties rows to `auth.uid()`; anonymous access is revoked.
- **Repayments** use a composite foreign key `(lending_record_id, user_id)` to `lending_records(id, user_id)`, so a repayment can never point at another user's loan.
- **Server-derived balances:** triggers overwrite `outstanding_amount` and `status` on lending records and recalculate them on every repayment insert, update or delete. Overpaying is blocked in the database, not only in the UI.
- **Categories:** clients cannot call the internal seeding function. `update_category` and `delete_category` are `SECURITY DEFINER` functions that require authentication, verify ownership and apply all changes in one transaction.
- **Input validation:** the app validates before sending; the database repeats the important checks (amounts > 0, allowed currencies/payment methods/statuses, lengths, colors, expected date ≥ lent date, unique category names per user).
- **No duplicate submissions:** every save/delete/repayment button disables while the mutation is pending; React Query invalidates relevant caches on success so dashboard, history, analytics, reports and lending update at once.
- **Auth changes** clear the query cache; sessions refresh while the app is foregrounded.
- **Error handling:** friendly messages for invalid credentials, unverified email, weak password, network failures and database errors; loading, empty and retry states on data screens.

## 6. How money is counted

- Expense analytics, dashboard default totals and reports are always for **one currency at a time**. The default currency (INR unless changed in Settings) drives the main dashboard; other currencies are shown as separate totals, never converted or summed.
- Lending has its own currency column and its own per-currency summaries:
  - **Total lent:** sum of loan amounts.
  - **Money received:** sum of all repayments recorded.
  - **Outstanding:** sum of remaining balances on open loans.
  - **Fully repaid:** total value of loans whose status is `repaid` (closed loans). It is not added to "Money received".
- Lending records and repayments are never included in expense totals, charts or insights.

## 7. Project structure

```
src/
  app/                    Expo Router screens
    (auth)/               welcome, login, register, forgot-password
    (tabs)/               index (Home), transactions, add, analytics, settings
    expense-form.tsx      add/edit expense modal
    lending/              lending list, form, detail with repayments
    reports.tsx           monthly reports + export
    categories.tsx        category management
    profile.tsx           edit profile
    change-password.tsx   change password
    reset-password.tsx    recover a forgotten password
  components/
    ui/                   design-system components (Button, Input, Card, ...)
    charts/               SVG donut, monthly bars, daily bars, comparison
    navigation/           custom bottom tab bar
  contexts/               Auth, Theme, Toast
  hooks/                  React Query hooks (expenses, lending, categories)
  lib/                    analytics, lending, export, dates, format, currencies, categories
  services/               Supabase queries and mutations
  theme/                  three light themes and shared design tokens
supabase/migrations/      complete schema, RLS, triggers, functions
scripts/verify-database.mjs   in-memory database verification
tests/                    logic tests (Bun)
```

## 8. Design system

- Background `#F8F7FC`, cards `#FFFFFF`, primary `#6D28D9`, secondary `#7C3AED`, charcoal text, neutral grey secondary text.
- Rounded cards (20–24 px radius), soft shadows, consistent 18 px screen gutters, 44–52 px touch targets.
- Manrope typography; category icons from Ionicons inside soft colored badges.
- Bottom tabs: Home, Transactions, centered purple Add (+), Analytics, Settings.
- Light themes: **Lavender** (default), **Mist** (cool neutral), **Rose** (soft rose); all keep the purple accent. Theme is saved to the profile.
- Layouts adapt up to tablet widths and scroll on small phones; charts and forms are mobile-first, not shrunken desktop pages.

## 9. Notification preferences

Settings stores three reminder preferences on the profile (`Daily expense reminder`, `Monthly summary`, `Repayment due reminders`). They persist and sync like the other preferences. The app does not request push-notification permission and does not send push notifications; these switches record the user's preference only. No transactions, balances or reports depend on them.
