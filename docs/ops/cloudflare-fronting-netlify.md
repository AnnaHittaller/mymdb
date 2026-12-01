# Cloudflare in front of Netlify (MyMDb)

Use this when `mymdb.eu` bot traffic still consumes too many **Netlify serverless invocations** after in-repo guards (junk 404, guest edge redirect, robots, UA blocker).

Cloudflare sits on **DNS** and answers many requests at the edge **before** Netlify runs the Nuxt server handler.

## What you gain

| Layer | Benefit |
|--------|---------|
| **CDN cache** | Repeat `GET /`, `/login`, `/register`, static files → fewer Netlify **function** invocations |
| **Bot Fight Mode** (Free) | Obvious bots challenged or blocked at CF |
| **WAF / rate rules** (paid tiers) | Cap bursts on `/login`, `/register` |
| **DDoS / TLS** | At Cloudflare edge, not on origin |

Netlify still hosts the app, Firebase, TMDB proxies, and `__session`. Cloudflare only reduces how often the origin runs.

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

## 4. Cache rules (high impact)

**Rules** → **Page Rules** (Free: limited count) or **Cache Rules** (newer UI):

For **Free**, one combined pattern if needed:

- **URL**: `mymdb.eu/login*` OR create separate rules for `/`, `/login`, `/register`
- **Settings**: Cache Level **Cache Everything**, **Edge TTL** 1 day (adjust later)

Better (Cache Rules, if available):

1. **Anonymous HTML shell**  
   - Expression: `(http.host eq "mymdb.eu" and http.request.uri.path in {"/" "/login" "/register" "/legal" "/about" "/contact"})`  
   - Cache eligibility: **Eligible**  
   - Edge TTL: 1 hour – 1 day  
   - Optional: bypass cache when `http.cookie` contains `__session` (requires Cache Rules with cookie bypass on paid or expression)

2. **Static assets**  
   - `starts_with(http.request.uri.path, "/_nuxt/")` → long TTL (already immutable)

3. **Do not cache**  
   - `/api/*`, `POST` methods, anything with `__session` cookie

Signed-in users must not get a cached anonymous homepage. If cookie bypass is not available on Free, prefer caching only **`/login`** and **`/register`** (what your logs show bots hammering).

## 5. Bot protection

**Security** → **Bots** → enable **Bot Fight Mode** (Free).

Optional later: **Super Bot Fight Mode** (paid), custom WAF rule to block empty User-Agent (you already block this on Netlify UA blocker — CF adds another layer).

## 6. Rate limiting (optional, paid)

If `/login` probes stay high:

- Rule: `http.request.uri.path eq "/login"` or `/register`  
- Rate: e.g. 60 requests / minute / IP → **Block** or **Challenge**

## 7. Verify

1. `curl -sI https://mymdb.eu/` → look for `cf-cache-status: HIT` on repeat requests.
2. Netlify **Functions** chart: invocations/hour should drop vs pre-Cloudflare.
3. Google sign-in still works (authorized domains unchanged).
4. Signed-in: hard refresh `/` — lists still yours (if you cached `/` without cookie bypass, disable cache on `/` until cookie rule exists).

## 8. What stays on Netlify

- Builds, env vars, User Agent Blocker, `guest-auth-redirect` edge function
- Server handler for cache misses, API routes, `POST /api/__session`
- Legacy **125k invocations** meter — Cloudflare only lowers the **arrival rate**

## Rollback

Set DNS back to Netlify-only nameservers or grey-cloud records (DNS only, no proxy) if something breaks. Remove Cloudflare cache rules if stale login page appears.

## Order of operations with this repo

1. Deploy **guest auth edge redirect** + Nitro guard (browse/register bots stop running full SSR).
2. Observe Netlify logs for a day.
3. Add Cloudflare if `/login` volume is still too high for the monthly cap.