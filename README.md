# ATHAR 365 | أثر

Independent bilingual Community Track demo for Tatweer Hackathon, Liwa, Al Dhafra.
The supplied ATHAR CRM MVP inspired the Liwa seller catalog, digital passport and
seller follow-up flow. This edition replaces the browser-only CRM store with a
separate, database-backed Worker. It is independent of KBT ERP.

## Run and verify

Require Node.js 24+. No npm dependencies are needed. Run `npm test` to build the
Cloudflare Worker and run the API integration tests with real SQLite through a
D1-compatible test adapter. The Cloudflare D1 production binding is named `DB`.
The schema migration is `drizzle/0000_athar.sql`; demo seed rows are fixed and
kept out of the schema migration. `npm run build` emits `dist/server/index.js`.
If deploying to ChatGPT Sites, provision a new Site and set your own project ID
and the named D1 binding in `.openai/hosting.json`. This is not a GitHub Pages
static app.

## Demo workflows

- Market: browse fictional Liwa sellers, open a dedicated storefront and create a test seller and product.
- CRM: seller sign-in, add a fictional contact with explicit consent, edit follow-up, and withdraw consent. Only the owning seller can access its CRM.
- Passport: favorite a seller and generate a QR code for their public storefront.
- Box and Demand: request a monthly box or join city-based demand. Seller can review requests; no subscription billing or complete order fulfillment.
- Marketing: local templates produce Arabic/English suggestions. No generative AI provider, credentials or automatic outbound messages.
- Impact: aggregate demo activity and stated demand. Requests are not sales, revenue or environmental savings.

Use reserved example email domains and dedicated demo passwords. Do not enter
real names, contact details, sales or payment information. This demo is not a
production customer database. Participation consent for a live pilot, external
seller verification, billing, real-world evidence, automated delivery and
message channels are outside the public demo.

## Submission

See [the English plan](SUBMISSION-PLAN.txt). The public source repository is
separate from any Git repository assigned by the organizers. Follow instructions
in your Tatweer dashboard for the official submission. Never upload live
customer data, private access links or credentials.

## QR dependency

The bundled QR algorithm is derived from the MIT-licensed Kazuhiko Arase QR
implementation as distributed by qrcode-terminal. Third-party attribution and
license text are in `vendor/qrcode`.

## Install on a phone

Open the deployed HTTPS address. On iPhone, Safari > Share > Add to Home
Screen; turn on Open as Web App if offered. On Android, Chrome > menu > Install
app or Add to home screen. See the bilingual instructions at /install.html.
No app store is required. The service worker caches only the public offline
notice. Account, market and order requests still need an internet connection;
nothing personal is cached for offline use, and push is not configured.

## Marketplace catalog

Product photos for the three sample SKUs are synthetic, editorial
illustrations; they do not identify or photograph real sellers. Seller
listings use the same-origin category art as an illustration and a
neutral illustrated category photo for other listings. Catalog metadata
adds four nullable/defaulted fields in an additive migration. Existing seller
identities, product IDs, visitor sessions, favorites, CRM records, and request
history are not re-created. The same public Site URL and GitHub URL remain in use.

To run a disposable browser preview, run `npm run dev`. It seeds an in-memory
SQLite fixture and does not connect to the hosted D1 database.

## Guided demo

Use the homepage shortcuts or top tabs for sample flows. Seller CRM offers a
credential-free, cookie-scoped private demo workspace containing explicitly
fictional training records. Its storefront and activity are excluded from the
public market and public impact metrics. The normal seller sign-in is unchanged.
Demand and Box fill examples without submitting; the visitor must explicitly
consent to save a request. Marketing can generate a paired Arabic/English
template example and does not contact anyone. Impact separates arithmetic
examples from live demo activity, and neither represents confirmed revenue.

## ATHAR AI beta

See [implementation, privacy, test and hackathon disclosure notes](ATHAR-AI.md).
