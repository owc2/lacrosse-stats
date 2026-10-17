# Stripe Checkout: remaining setup

This is the single source of truth for remaining Stripe setup. Scenario A applies: the existing Checkout Session call is in [server/billing.ts](server/billing.ts). Stripe SDK **23.0.0** is installed, so `ui_mode` is `hosted_page`. The Stripe client keeps its SDK-default API version; no version is pinned or guessed.

## Values to Replace

There are **no sample-only placeholders** in the existing Checkout call. No Stripe Price ID needs replacing: the existing inline recurring price is now **USD 2999 cents ($29.99) per month**.

**Files containing placeholder Checkout values:** None.

| Field | Current value | Action |
|---|---|---|
| `mode` | `subscription` | Already matches monthly recurring billing. |
| `success_url` | Current app origin + `/lacrosse/?billing=success#dashboard` | Already returns to the deployed app. |
| `cancel_url` | Current app origin + `/lacrosse/?billing=cancelled#dashboard` | Already returns to the deployed app. |
| `line_items` | Existing Lacrosse Stats Pro inline USD monthly price, 2999 cents, quantity 1 | No pre-created product or Price ID required. |

These are real application values, not the sample placeholders. Existing subscriptions retain their Stripe prices; this change applies to newly created Checkout sessions and does not migrate existing subscribers. The existing idempotency key has a new pricing/configuration prefix so an earlier $20 checkout is not reused.

## Checkout Studio Parameters — Pending Account-Linking Decision

**Prepared destination:** [server/billing.ts](server/billing.ts)

The table below is the requested configuration, prepared locally but **not deployed yet**. The instruction to remove unlisted fields conflicts with the existing `customer`, `client_reference_id`, and `subscription_data.metadata.user_id` account link. Removing that metadata prevents the unchanged webhook from granting Pro. Confirm whether to retain these three fields before applying the Checkout Studio patch. The log-out and $29.99 monthly-price changes are independent and can be deployed immediately.

| Parameter | Value |
|---|---|
| `ui_mode` | `hosted_page` |
| `billing_address_collection` | `auto` |
| `phone_number_collection` | `{ "enabled": true }` |
| `automatic_tax` | `{ "enabled": false }` |
| `allow_promotion_codes` | `false` |
| `payment_method_collection` | `always` |
| `submit_type` | `auto` |
| `name_collection` | `{ "individual": { "enabled": true }, "business": { "enabled": true, "optional": true } }` |
| `saved_payment_method_options` | `{ "payment_method_save": "enabled" }` |
| `integration_identifier` | `hosted_mobile_app_0001` |
| `origin_context` | `mobile_app` |

The mobile origin and integration identifier are intentionally the exact Checkout Studio settings requested, although this application is a website.

## Setup and Next Steps

1. Create/activate the Stripe account at [Stripe Dashboard](https://dashboard.stripe.com/). Use a sandbox/test mode first.
2. In Cloudflare → Workers & Pages → **lacrosse-stats** → Settings → Variables and Secrets → **Production**, configure **secrets** named `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET`. Never put credentials in GitHub or chat. Local development uses these same names in the ignored `.dev.vars` file; [`.dev.vars.example`](.dev.vars.example) lists the names. Server secrets have no `VITE_` prefix. Hosted Checkout does not require a browser publishable key.
3. In the matching Stripe mode, add the webhook destination **`https://avenyx.xyz/lacrosse/api/billing/webhook`** and select `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, and `customer.subscription.deleted`. Set `STRIPE_WEBHOOK_SECRET` to this destination's signing secret.
4. Enable the Stripe **Customer portal**, including cancellation, payment method updates and invoices.
5. After changing secrets, retry the Pages production deployment or push to `main`.
6. Sign in, use the first free-game export, then try exporting another game. Checkout should show **$29.99 billed monthly**, phone collection and name collection. In test mode use **4242 4242 4242 4242**, a future expiry and any test CVC/postal code. Never use a real card in test mode.
7. Confirm Stripe webhook deliveries succeed and that verified active subscription status unlocks additional exports. Returning from Checkout alone must not grant access. Verify cancellation through the portal revokes additional export access once the subscription becomes inactive.
8. Test a declined card with **4000 0000 0000 0002** and confirm no Pro access is granted. Use test credentials only for these test cards.
9. When ready, activate live payments, replace both secrets with the matching live values, configure the portal and webhook in live mode, and redeploy. Do not mix test and live customer IDs or secrets.

**Existing flow:** authenticated Subscribe button → existing billing endpoint → Stripe-hosted Checkout → existing signed webhook → D1 subscription record → server-enforced export entitlement. Existing auth, datastore, webhook and billing portal routes are unchanged. The account-linking fields are preserved until the pending decision is resolved. No new payment endpoint or infrastructure was added. The only new integration file is this checklist.

Automatic tax is disabled as requested. Any future product/price change belongs in the existing Checkout `line_items`, and the displayed price must stay consistent. Subscription fulfillment and status tracking use the existing D1 `subscriptions` table and verified webhook.

Resources: [Checkout Session API](https://docs.stripe.com/api/checkout/sessions/create), [Stripe testing](https://docs.stripe.com/testing), [Stripe Support](https://support.stripe.com), [Stripe MCP](https://docs.stripe.com/mcp).
