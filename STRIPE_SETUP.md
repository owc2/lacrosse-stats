# Connect Stripe to Lacrosse Stats

For the current remaining setup checklist and Checkout Studio status, use [STRIPE_INTEGRATION_TODO.md](STRIPE_INTEGRATION_TODO.md).

The integration is ready for **USD $29.99 per month**, with one free game export per account before a subscription is required. Tracking remains free. Prices are shown when upgrading, not while signing up. Stripe is not connected yet, so the site cannot collect payments.

## 1. Create and activate your Stripe account

1. Open [Stripe registration](https://dashboard.stripe.com/register), create your account, and verify your email.
2. Choose **Activate payments** or complete the account setup checklist. Stripe will ask for your business details, identity verification, and a bank account for payouts. Enter these directly in Stripe.
3. You can test the integration in a Stripe sandbox/test mode while activation is pending. Real payments require an activated account.

You do **not** need to create a product, payment link, or recurring price. The app creates the $29.99/month subscription through Stripe Checkout. Do not paste API keys, bank details, or identity documents into chat or GitHub.

## 2. Add the API secret key to Cloudflare

First use a sandbox/test key to verify checkout. Switch both secrets to their live equivalents only after testing and activation.

1. In Stripe, open **Developers → API keys** (you can also search the Dashboard for “API keys”). Copy the **Secret key**, not the publishable key.
2. In Cloudflare, open **Workers & Pages → lacrosse-stats → Settings → Variables and Secrets**. Select **Production**.
3. Add a **Secret** with these fields:

   | Name | Value |
   |---|---|
   | `STRIPE_SECRET_KEY` | The Stripe secret key (`sk_test_…` for testing, `sk_live_…` for live payments) |

   The name must literally be `STRIPE_SECRET_KEY`. Paste the actual credential into the **Value** field, with no quotes. Never use the credential itself as the name. No `VITE_` prefix is needed; no publishable key is used by this hosted Checkout flow.

## 3. Create the webhook

1. In the **same Stripe account and same sandbox/live mode**, open **Workbench → Webhooks** (or **Developers → Webhooks / Event destinations**).
2. Add a destination for **your account** and select these events:

   - `checkout.session.completed`
   - `customer.subscription.created`
   - `customer.subscription.updated`
   - `customer.subscription.deleted`

3. Choose a **Webhook endpoint** destination and use this exact URL:

   ```text
   https://avenyx.xyz/lacrosse/api/billing/webhook
   ```

4. Open the new endpoint and reveal its **Signing secret**, which begins with `whsec_`.
5. In Cloudflare’s **lacrosse-stats → Production → Variables and Secrets**, add another Secret:

   | Name | Value |
   |---|---|
   | `STRIPE_WEBHOOK_SECRET` | This endpoint’s `whsec_…` signing secret |

The webhook activates or revokes export access after Stripe verifies the subscription status. Merely returning from Checkout does not unlock exports. Do not use a Stripe CLI signing secret for the production Dashboard endpoint.

## 4. Enable subscription management

In Stripe, open **Settings → Billing → Customer portal** (or search “Customer portal”). Enable subscription cancellation, payment method updates, and invoice history, then save the configuration. The website’s **Manage subscription** button opens this portal.

## 5. Redeploy and test

1. Save both Cloudflare secrets, then open **lacrosse-stats → Deployments → latest production deployment → Retry deployment**. Alternatively, ask me to redeploy after the secrets are saved.
2. Sign in to Lacrosse Stats and record two small games. Download the first game’s spreadsheet for free.
3. Try downloading the second game, then choose **Subscribe for $29.99/month**. Stripe Checkout should display **$29.99 billed monthly**.
4. In Stripe test mode, use a Stripe test card such as `4242 4242 4242 4242`, a future expiry date, and a test CVC. Do not enter a real card in test mode.
5. After the payment and signed webhook arrive, reload Insights. Both game downloads and full-season downloads should work.
6. Open **Account → Manage subscription** and confirm cancellation works. When Stripe marks the subscription inactive, additional game exports must be blocked; the original free game remains downloadable.
7. In Stripe, inspect the webhook destination’s deliveries. The relevant real subscription events should receive HTTP `200` responses. A fake unsigned request should fail with `400` once billing is configured.

## 6. Go live

After activation and a successful test, get the **live** API secret key, create the same webhook destination in **live mode**, and replace both Cloudflare Production secrets with the live values. Configure the customer portal in live mode as well, then redeploy again. Do not mix a test API key with a live webhook secret, or vice versa.

If you have already created test subscriptions, keep testing separate from customer accounts and ask for a test-to-live migration check before launch; Stripe customer/subscription IDs belong to their original mode.

## Troubleshooting

- **Subscribe button is disabled:** both correctly named secrets must be present on the Pages project’s Production environment, followed by a redeploy.
- **Payment succeeds but exports stay locked:** check the webhook URL, selected events, delivery response, and signing secret. The API key and webhook must belong to the same account/mode.
- **Manage subscription fails:** enable and save the customer portal in the matching mode.
- **“No such customer” after switching modes:** an account still has a Stripe customer ID from the other mode. Ask for the mode migration check; do not delete game recordings or free-export allowances.

References: [Stripe API keys](https://docs.stripe.com/keys), [Stripe webhooks](https://docs.stripe.com/webhooks), [Stripe testing](https://docs.stripe.com/testing), [Customer portal](https://docs.stripe.com/customer-management).
