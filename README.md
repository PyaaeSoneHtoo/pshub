# PS Hub

Static digital-products store for GitHub Pages — **pshub.dpdns.org**

Myanmar-first: MMK first, USD/USDT and AED options. Digital products sourced
from Telegram Bot API suppliers, managed in the built-in Admin panel.

## How it works

- Pure static site: `index.html` + `style.css` + `script.js`. No build step, no server.
- All data (products, cart, orders, settings, bot API sources) lives in the
  visitor's browser `localStorage`.
  - ⚠️ That means products/orders added in Admin exist **only in that browser**.
    To publish a catalog for everyone, export products JSON from Admin and
    commit it / bake it into the site, or add a real backend later.
- Pricing: supplier USD price + profit (default 20%).
  - USD/USDT = USD × 1.20
  - AED = USD × 3.67 × 1.20
  - MMK = USD × MMK rate × 1.20 — rate is blank until the owner sets it in
    Admin (Binance P2P rate). No rate is ever invented.
- Checkout: KBZPay / Wave Money / Myanmar bank transfer / Binance (USDT).
  Payment details start blank; owner fills them in Admin → Settings.
- Bot API sources: Admin → Bot API Sources. Add base URL + products path +
  token (stored only in that browser, shown masked). Sync fetches
  `baseUrl + path` with `Authorization: Bearer <token>` and expects an array
  or `{products:[...]}` with `name`, `price_usd`, `category`, `description`.
  - ⚠️ CORS: if the supplier API does not send `Access-Control-Allow-Origin`,
    browser sync will fail. Use JSON import, or put a small proxy/server in front.

## Deploy (GitHub Pages + pshub.dpdns.org)

1. Create GitHub repo `PyaaeSoneHtoo/pshub` (empty, no README).
2. Push this folder:
   ```bash
   git remote add origin git@github.com:PyaaeSoneHtoo/pshub.git
   git push -u origin main
   ```
3. Repo → Settings → Pages → Source: **Deploy from a branch** → `main` / `/ (root)`.
4. Custom domain: `pshub.dpdns.org` (the `CNAME` file in this repo already sets it).
5. DigitalPlat dashboard → `pshub.dpdns.org` DNS → add A records:
   ```
   185.199.108.153
   185.199.109.153
   185.199.110.153
   185.199.111.153
   ```
   (host `@` / root). Optionally `www` CNAME → `pyaaesonehtoo.github.io`.
6. Wait for DNS + TLS, then enable **Enforce HTTPS** in Pages settings.

Site will be live at https://pshub.dpdns.org (and https://pyaaesonehtoo.github.io/pshub/ before DNS).

## Local preview

```bash
python3 -m http.server 8000
# open http://localhost:8000
```
