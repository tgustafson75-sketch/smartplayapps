# smartplayapps.com

The SmartPlay AI home site. Static, no build step.
Vercel project: `smartplayapps-web`. Push to `main` deploys.

## Files

- `index.html` — the whole site. Self-contained: the SP monogram and both
  favicons are inlined as base64 data URIs, so the only external request is
  Google Fonts (Sora + Inter).
- `card.html` — digital business card, served at `/card` via `cleanUrls`.
  The QR is inlined and encodes `https://smartplayapps.com`; it was generated
  with error correction level H and only written after OpenCV decoded it back
  at both full size and 260px, so it is verified scannable rather than assumed.

## Brand

Midnight Navy `#0A0F1F` · Deep Indigo `#1A1F4D` · Electric Cobalt `#2563FF` ·
Soft Violet `#8B5CF6` · Warm Silver `#D1D5DB` · Off-White `#FAFAFC`.
Sora Semibold display, Inter body. Node-terminal **S** monogram.
Tagline: *Intelligence made useful.*

Deliberately NOT the SmartPlay Caddie palette — Caddie is dark green and cream.

## Domain

`smartplayapps.com` 308-redirects to `www.smartplayapps.com`, which serves the
site. This is the opposite of smartplaycaddie.com, where the apex is canonical
because Apple App Review and Search Console hold apex URLs. Both work; the
difference is deliberate and was left alone rather than changed under a live
site for consistency's sake.

## Investor traction (`/traction.json`)

The Traction slide on `/investors` stays hidden until `traction.json` exists at the
site root with real numbers. Numbers come from the Command Center (Cowork). Format:

```json
{ "asOf": "2026-11-15", "source": "Command Center", "headline": "optional",
  "metrics": [ { "value": "1,234", "label": "what it counts" } ] }
```

No file, no `asOf`, or no metrics means no slide. Never commit placeholder numbers.

## Pro checkout: live setup

Stripe went live for SmartPlay AI LLC on 2026-12-01. Code: `lib/pro.js` and
`api/pro/` (checkout, status, manage, webhook). This site holds no Stripe API
key; Stripe only calls it, through the webhook.

- **Account:** SmartPlay AI LLC, `acct_1U9w7JRpdXHmjzKH`, Verified. Card
  statement name `SMARTPLAY AI`. Support email tim@smartplayapps.com, support
  URL https://www.smartplayapps.com/contact, privacy URL
  https://www.smartplayapps.com/privacy. No terms-of-service URL (the site has
  no terms page).
- **Selling:** Defender Pro only, $4.99/month. Payment Link
  `plink_1Uhx66RpdXHmjzKH6x81lsXd` =
  https://buy.stripe.com/fZufZj3VagXzc8X1Le8IU00. Subscription metadata
  `app=defender`; after payment it redirects to
  https://www.smartplayapps.com/pro/thanks?app=defender. Promotion codes
  allowed. Managed Payments off.
- **Customer portal:** `bpc_1Uhx9RRpdXHmjzKHHWuU68Nb`, sign-in link
  https://billing.stripe.com/p/login/fZufZj3VagXzc8X1Le8IU00. Customers can
  cancel (at the end of the billing period), update their card and see
  invoices.
- **Webhook:** `we_1UhxBSRpdXHmjzKHMVRY7gsk` "SmartPlay Pro checkout
  (smartplayapps.com)" → https://www.smartplayapps.com/api/pro/webhook, API
  version `2026-08-26.dahlia`, events `checkout.session.completed`,
  `customer.subscription.created`, `customer.subscription.updated`,
  `customer.subscription.deleted`.
- **Vercel** project `smartplayapps-web`, Production env (names only; values
  live in Vercel, never in the repo):
  - `PRO_LINK_DEFENDER`
  - `PRO_PORTAL_URL`
  - `PRO_LIVEMODE` (=1, so only live-mode subscriptions count)
  - `STRIPE_WEBHOOK_SECRET` (sensitive)

  Redeployed 2026-12-01 as `dpl_6bWzz78cvMo5TZQefmwjUjHN9cix`.
- **Database:** functions `pro_link` and `pro_set_status` in Supabase project
  SmartPlay Academy (`yjxitkapnzhbbnarwfdg`).
- **Tested live 2026-12-01:** `/api/pro/checkout` 302s to the live link with
  `client_reference_id=defender_<key>`; `/api/pro/status` answers
  `{"pro":false,"status":"none"}` for a new key; `/api/pro/manage` 302s to the
  portal; an unsigned webhook gets 400 and the log shows the secret is loaded.
  No real purchase made yet.
- **Payouts:** automatic, daily, all revenue to the company's Novo business
  checking account. Novo's Stripe integration is connected.
- **Sandbox:** `acct_1U9w7TRw82xkn9t5` ("SmartPlay AI LLC sandbox") is only for
  the preview branch `feat/pro-checkout`. It has no webhook and still shows
  `SMARTPLAYCADDIE.COM` as its statement name. Left as is on purpose.
