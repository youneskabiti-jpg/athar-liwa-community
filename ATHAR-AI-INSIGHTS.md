# ATHAR AI Insights: data provenance and integration

## API

- `sellerInsights(db, authenticatedSellerSlug, {now})` returns data only for the server-authenticated seller. The route must use `seller(db, req, true)` and pass the session-derived slug, never a caller's slug. Return the result with `Cache-Control: no-store`. All request and CRM queries bind the seller scope.
- `publicInsights(db, {now})` returns demo-activity aggregates only; private demo workspaces are excluded, and city demand requires at least three distinct consented browser tokens. The browser tokens themselves are not returned.
- `modelFacts(result)` produces a condensed allowlist of non-identifying metrics for generative grounding. It omits seller aggregates below three engaged visitor tokens, and always omits geography, raw order IDs, raw contact IDs, contact details, tokens, precise dates, individual patterns, and free text. Do not send the full result to a model. Model generation is a separate and optional layer; these calculations are deterministic, not simulated model output.
- `now` defaults to `Date.now()`; the injected clock is for tests, not HTTP inputs.

## Evidence and limits

- A "request" is a stored demo expression of interest, not an order payment, sale, or shipped item. A seller's "accepted" flag is its request workflow state only. The app has no verified commerce or satisfaction data. Revenue, verified sales, repeat purchases and satisfaction are explicitly `null`. Do not convert requested units into revenue.
- A repeat-request visitor is a consenting browser identity with multiple non-declined, non-withdrawn order requests to that seller. It is not a known customer, verified repeat purchaser, cross-device identity, subscription, or completed order. Consent withdrawals are excluded from reports.
- Seller follow-up cards require nonwithdrawn CRM consent and a due date. The authorized seller receives the contact's internal reference for same-origin navigation but not an inferred link to a browsing identity. Drafts must not be sent automatically. Recheck consent when acting on a recommendation. No personal details go to a model.
- Weekly windows are eight **complete** UAE-calendar Monday-through-Sunday weeks; current partial week does not enter the estimate. Require an observed request at or before the window start, 24 qualifying requests within the eight weeks, and at least four active weeks. Forecast only next displayed week's demo request volume using the prior four complete weeks' rounded mean. The observed range is historical spread, not a confidence interval. Tabular outputs should explicitly label observations versus estimates.
- Number of sellers added reflects listing activity, not business or revenue growth. Do not claim economic uplift based on these metrics.
- Verified purchases need separate fulfilment/payment records with a clear event source, consented stable linkage and first-party audit; loyalty/satisfaction requires real volunteered inputs. Those are not represented in the baseline schema.

## Testing

Packaged: `node --test test/ai-insights.test.mjs`. Standalone: `ATHAR_BASE=/path/to/app node --test test/ai-insights.test.mjs`. No inference, recurring cost, remote calls, or migrations are required.
