# Push-up Bros 💪

A Persian, RTL, mobile-first push-up tracker with a cyberpunk glassmorphism interface, live crew updates, a workout library, monthly leaderboard, PWA installation and Firebase Cloud Messaging notifications.

## Stack
- React + TypeScript + Vite
- GitHub Pages
- Supabase Auth, Postgres, Row Level Security and Realtime
- Firebase Cloud Messaging (web push)
- PWA manifest and service workers

## Local preview
```bash
npm install
npm run dev
```

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to connect your Supabase project. Without them, the app opens in a local demo session; demo entries are kept in memory only.

## Supabase setup
1. Open Supabase SQL Editor and run `supabase/schema.sql`. This is safe to re-run and adds the exercise type column and push subscription table.
2. For Release 1.0, run `supabase/migrations/20261216_workout_upgrade.sql` after the base schema. It adds workout sessions and links new set entries while preserving existing records.
2. In Authentication > URL Configuration, add your GitHub Pages URL to Site URL and Redirect URLs.
3. Set GitHub Actions secrets `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
4. Sign up the first account and promote it to admin in SQL Editor:
   `update public.profiles set role='admin' where id=(select id from auth.users where email='YOUR_EMAIL');`
5. Ensure Realtime is enabled for `profiles` and `pushup_entries` (the SQL attempts to add both to `supabase_realtime`).

The browser anon key is public by design; database security is enforced by RLS. Never put the Supabase service-role key in Vite variables or source control.

## Remove the old SMS deployment
Deleting the source file from Git does not automatically remove an Edge Function already deployed in Supabase. After you confirm the push-notification setup, remove the old function with `supabase functions delete send-sms` and delete the unused `SMS_API_TOKEN`, `SMS_LINE` and related SMS secrets from Supabase.

## Firebase push notifications
1. Create a Firebase project and register a Web App.
2. Enable Firebase Cloud Messaging. Generate a Web Push certificate key pair (VAPID) in Project Settings > Cloud Messaging.
3. Add these GitHub Actions repository secrets so they are available during the Vite build:
   - `VITE_FIREBASE_API_KEY`
   - `VITE_FIREBASE_AUTH_DOMAIN`
   - `VITE_FIREBASE_PROJECT_ID`
   - `VITE_FIREBASE_STORAGE_BUCKET`
   - `VITE_FIREBASE_MESSAGING_SENDER_ID`
   - `VITE_FIREBASE_APP_ID`
   - `VITE_FIREBASE_VAPID_KEY`
4. Create/download a Firebase service account JSON with Firebase Cloud Messaging permissions. Store its complete JSON as the Supabase Edge Function secret `FIREBASE_SERVICE_ACCOUNT`.
5. Deploy the notification function:
   ```bash
   supabase functions deploy send-push
   supabase secrets set FIREBASE_SERVICE_ACCOUNT='{"type":"service_account",...}'
   ```
   Use the complete service-account JSON in place of the shortened example. Do not commit this JSON or expose it in frontend variables.
6. Redeploy the GitHub Pages site after setting the GitHub secrets. Each member must open the installed/HTTPS site and tap the bell to grant notification permission and register their device.

Web push requires HTTPS and a supported browser. iOS users should install the site to their Home Screen and open the installed app before enabling notifications. Delivery depends on browser permission, device settings and Firebase configuration.

## PWA
GitHub Pages serves the manifest and service worker under `/push-up-bros/`. On a supported mobile browser, use the browser's Install or Add to Home Screen command. The first visit requires a network connection; the service worker caches the app shell and visited static assets for subsequent loads. Authentication and shared workout data still require an internet connection.

## GitHub Pages deployment
1. Repository Settings > Pages > Build and deployment > Source: GitHub Actions.
2. Add the Supabase and Firebase build secrets listed above.
3. Push to `main` or run the workflow manually.
4. Site URL: https://ramtinvedadi.github.io/push-up-bros/

## Exercise learning library
The library includes standard, incline, knee, wide, diamond, decline, pike, archer, Spiderman, explosive, staggered-hand and T push-up variations. It includes technique cues and cautions. The current demo panel is a schematic illustration with links to further reading, not a medical assessment or a motion-analysis GIF. Learn the easier variations first and stop if a movement causes sharp or unusual pain.
