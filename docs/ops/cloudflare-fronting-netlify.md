# Cloudflare in front of Netlify (MyMDb)

Use this when `mymdb.eu` bot traffic still consumes too many **Netlify serverless invocations** after in-repo guards (junk 404, guest edge redirect, robots, UA blocker).

Cloudflare sits on **DNS** and answers many requests at the edge **before** Netlify runs the Nuxt server handler.

## What you gain

| Layer | Benefit |
|--------|---------|
| **CDN cache** | Repeat `GET /`, `/login`, `/register`, static files → fewer Netlify **function** invocations |
| **Bot Fight Mode** (Free) | Obvious bots challenged or blocked at CF |
| **Cache Rules** (Free: 10 rules) | Cookie-aware HTML cache at the edge (`__session` bypass) |
| **WAF / rate rules** | Free: **one** rate limiting rule; Pro+ for more |
| **DDoS / TLS** | At Cloudflare edge, not on origin |

Netlify still hosts the app, Firebase, TMDB proxies, and `__session`. Cloudflare only reduces how often the origin runs. **`POST /api/__session`** is capped at the origin (see below) when client sync loops or abuse would burn the invocation quota.

## Prerequisites

- Domain DNS manageable at Magyar Hosting (or current registrar)
- Netlify site already published on `mymdb.eu`
- Firebase **authorized domains** unchanged (still `mymdb.eu`, `www.mymdb.eu`, `*.netlify.app`)

## 1. Create the zone

1. [Cloudflare Dashboard](https://dash.cloudflare.com/) → **Add site** → `mymdb.eu`.
2. Choose **Free** plan (enough to start).
3. Cloudflare shows **two nameservers** (e.g. `ada.ns.cloudflare.com`).

## 2. Point the domain to Cloudflare

At Magyar Hosting, set **nameservers** for `mymdb.eu` to Cloudflare’s pair (not individual A records to Netlify yet).

Wait until Cloudflare shows the zone **Active**.

## 3. DNS records (orange cloud = proxied)

Add records that point at Netlify. Typical pattern:

| Type | Name | Content | Proxy |
|------|------|---------|--------|
| CNAME | `@` | `apex-loadbalancer.netlify.com` or your Netlify apex target | **Proxied** (orange) |
| CNAME | `www` | your-site-name.netlify.app | **Proxied** |

Use the exact targets from Netlify **Domain management** → DNS instructions. Apex `@` may need ALIAS/ANAME at some providers; behind Cloudflare, use the apex target Netlify documents.

SSL/TLS mode: **Full (strict)** once Netlify serves a valid certificate for `mymdb.eu`.

## 4. Caching (Free plan)

Use **both** Page Rules (3 slots) and **Cache Rules** (10 on Free). **Cache Rules** take precedence over Page Rules for cache behaviour.

### Page Rules (keep as today)

| Pattern | Setting |
|---------|---------|
| `*mymdb.eu/api/*` | Cache Level: **Bypass** |
| `*mymdb.eu/login*` | Cache Everything + edge/browser TTL (e.g. 2h / 1d) |
| `*mymdb.eu/register*` | Same as login |

**Page Rules do not include “Bypass Cache on Cookie” on Free** (Business / Enterprise only). Do not add “Cache Everything” on `/` via Page Rules alone — signed-in users could get a cached anonymous shell.

### Cache Rules (cookie-safe HTML)

Use **Rules → Cache Rules**, not **Cache Response Rules**. Cache Rules decide eligibility at the **request** edge. Cache Response Rules only adjust headers on **responses** and do not replace this pattern.

Create **two** rules, in **this list order** (when both match, the **later** rule wins):

1. **Rule name:** `Cache anonymous homepage`  
   - **Custom filter expression:**

     ```
     (http.host eq "mymdb.eu" and http.request.uri.path eq "/" and http.request.method eq "GET")
     ```

   - **Cache eligibility:** Eligible for cache  
   - **Edge TTL (optional):** Add setting → Override → e.g. **2 hours** (align with login Page Rule), or respect origin (`Cache-Control` already marks anonymous `/` cacheable).

2. **Rule name:** `Bypass cache when signed in`  
   - Place this rule **below** rule 1 in the list.  
   - **Custom filter expression:**

     ```
     (http.host eq "mymdb.eu" and http.cookie contains "__session")
     ```

   - **Cache eligibility:** Bypass cache  

Rule 2 applies to signed-in traffic (including `GET /` with a session cookie) and overrides rule 1. Anonymous `GET /` can return `cf-cache-status: HIT` on repeat views.

Optional later: widen rule 1’s path list (`/legal`, `/about`, …) using `http.request.uri.path in {"/" "/legal" ...}`.

**Locale:** Anonymous HTML is English, so `GET /` stays one cache entry on Free. A guest whose browser language is `de` or `hu` switches after the page mounts. Signed-in language is on the user document, and `__session` already bypasses this cache. Do not bring back `mymdb_locale`. **Cache Key** cookie controls are Enterprise-only.

### Do not cache at the edge

- `/api/*` (Page Rule bypass)
- `POST` methods (including `POST /api/__session`)
- Requests with `__session` (Cache Rule 2)

## 5. Bot protection

**Security** → **Bots** → enable **Bot Fight Mode** (Free).

Optional later: **Super Bot Fight Mode** (paid), custom WAF rule to block empty User-Agent (you already block this on Netlify UA blocker — CF adds another layer).

## 6. Rate limiting

**Cloudflare Free** includes **one** rate limiting rule (e.g. US-scoped `/login`). You cannot add a second rule for `POST /api/__session` without replacing that rule or upgrading.

**Origin (this repo):** the session POST loop came from nuxt-vuefire calling `getIdToken(true)` inside `onIdTokenChanged` (each refresh schedules another POST). `plugins/mint-session-cookie.client.ts` replaces that plugin. Nitro still rate-limits **`POST /api/__session`** (15/min per IP, best-effort per warm instance): over the cap with an existing `__session` cookie → cheap **201**; otherwise **429**. Installed PWAs use `registerType: 'autoUpdate'` so they load the fix without a reinstall.

For `/login` HTML probes at the edge, keep your existing Cloudflare rate rule if configured.

## 7. Verify

1. Anonymous: `curl -sI https://mymdb.eu/ | grep -i cf-cache-status` twice → expect `MISS` then `HIT` after Cache Rules deploy.
2. Signed-in browser: hard refresh `/` — watchlist still correct (bypass rule).
3. Netlify **Functions** chart: invocations/hour should drop vs pre-Cloudflare.
4. Google sign-in still works (authorized domains unchanged).

## 8. What stays on Netlify

- Builds, env vars, User Agent Blocker, `guest-auth-redirect` edge function
- Server handler for cache misses, API routes, `POST /api/__session` (rate-limited)
- Legacy **125k invocations** meter — Cloudflare lowers the **arrival rate**; origin cap catches session POST storms

## Rollback

Set DNS back to Netlify-only nameservers or grey-cloud records (DNS only, no proxy) if something breaks. Remove or reorder Cache Rules if a stale anonymous homepage appears (purge cache after deploys).

## Order of operations with this repo

1. Deploy **guest auth edge redirect** + Nitro guard (browse/register bots stop running full SSR).
2. Observe Netlify logs for a day.
3. Add Cloudflare if `/login` volume is still too high for the monthly cap.
4. Deploy **session sync rate limit** + Cache Rules for `/` when ready.

## Pitfalls

- Unknown-path guard must allow **`/_i18n/`**, **`/_nuxt`**, not only page routes.
- Caching `/` via Page Rules only on Free (no cookie bypass) risks signed-in users seeing the anonymous shell — use **Cache Rules** with `http.cookie contains "__session"` bypass instead.
- Do **not** Cache Everything `/login*` or `/register*` with a long browser TTL. Stale HTML can point at old `/_nuxt/*.css` hashes and break the shell after sign-in. Cache hashed assets; keep documents short-lived or bypass.
- A stuck PWA / service worker can loop **`POST /api/__session`** from a real IP without you actively browsing — clear site data if invocations spike again.