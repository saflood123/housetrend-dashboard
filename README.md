# HouseTrend Health Dashboard

A small static site that charts your HouseTrend health/fitness data (steps,
resting heart rate, weight, gym sessions, running/cycling activity) from the
same Supabase project the iOS app already writes to. No build step — plain
HTML/JS with `@supabase/supabase-js` and Chart.js loaded from CDN.

Out of scope: home/finance data and property meter readings — those live only
in your private iCloud via CloudKit, not Supabase, and aren't reachable here.

## Local development

ES module imports require `http(s)://`, not `file://`. From this folder:

```
python3 -m http.server 8000
```

Then open `http://localhost:8000`. Sign-in won't work locally until the Apple
provider redirect URLs (below) include `http://localhost:8000`.

## One-time setup before this will actually work

1. **Apple Developer Portal**: create a Services ID for this web app (separate
   from the native app's Bundle ID), enable Sign in with Apple, and register
   the web return URL as the Supabase auth callback:
   `https://jgokrdcduiqdxcnsbcdb.supabase.co/auth/v1/callback`. Add your
   GitHub Pages domain (and `localhost:8000` for local testing) as allowed web
   domains.
2. **Apple Developer Portal**: generate a private key for Sign in with Apple;
   note the Key ID and your Team ID.
3. **Supabase Dashboard** → Authentication → Providers → **Apple**: enable it
   and enter the Services ID (as Client ID), Team ID, Key ID, and the private
   key from step 2.
4. **Supabase Dashboard** → Authentication → URL Configuration: add this
   site's GitHub Pages URL (and `http://localhost:8000` for local testing) to
   the allowed Redirect URLs.
5. **GitHub Pages**: enable Pages on this repo (deploy from branch, `main` /
   root), and confirm the resulting URL exactly matches what was registered
   in steps 1 and 4.
6. Sign in once on the live site and spot-check the Supabase Table Editor to
   confirm real data is rendering for your user.

## File structure

- `index.html` — sign-in view + dashboard view markup
- `style.css` — chart chrome/ink tokens (light + dark), layout
- `src/supabaseClient.js` — the single Supabase client instance
- `src/auth.js` — sign in/out, session state
- `src/data.js` — fetch functions for each chart's data, filtered by date range
- `src/charts.js` — Chart.js setup per chart, plus the accessible table-view fallback
- `src/main.js` — wires auth state → data fetch → chart render, range/theme toggles
