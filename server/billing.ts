import { readText } from "./body";
import Stripe from "stripe";
import { respond, userFor } from "./auth";
function stripeClient(env: Env) {
  return new Stripe(env.STRIPE_SECRET_KEY.trim(), {
    httpClient: Stripe.createFetchHttpClient(),
  });
}
export async function billingRoute(request: Request, env: Env) {
  const path = new URL(request.url).pathname.replace(
    "/lacrosse/api/billing/",
    "",
  );
  if (path === "webhook" && request.method === "POST") {
    if (!env.STRIPE_SECRET_KEY || !env.STRIPE_WEBHOOK_SECRET)
      return respond({ error: "Billing is not configured" }, 503);
    const text = await readText(request, 1048576);
    if (text.length > 1024 * 1024)
      return respond({ error: "Payload too large" }, 413);
    const stripe = stripeClient(env);
    let event: Stripe.Event;
    try {
      event = await stripe.webhooks.constructEventAsync(
        text,
        request.headers.get("stripe-signature") ?? "",
        env.STRIPE_WEBHOOK_SECRET.trim(),
        undefined,
        Stripe.createSubtleCryptoProvider(),
      );
    } catch {
      return respond({ error: "Invalid webhook signature" }, 400);
    }
    let subscriptionId: string | null = null;
    if (event.type === "checkout.session.completed") {
      const s = event.data.object as Stripe.Checkout.Session;
      subscriptionId =
        typeof s.subscription === "string"
          ? s.subscription
          : (s.subscription?.id ?? null);
    } else if (
      [
        "customer.subscription.created",
        "customer.subscription.updated",
        "customer.subscription.deleted",
      ].includes(event.type)
    )
      subscriptionId = (event.data.object as Stripe.Subscription).id;
    if (subscriptionId) {
      // Retrieve the current Stripe state, rather than trusting an out-of-order event
      // payload. Redirecting back from Checkout never grants an entitlement.
      const sub = await stripe.subscriptions.retrieve(subscriptionId);
      const userId = sub.metadata.user_id;
      if (
        userId &&
        (await env.DB.prepare("SELECT id FROM users WHERE id=?")
          .bind(userId)
          .first())
      ) {
        const status = sub.status === "active" ? "active" : "inactive";
        const customer =
          typeof sub.customer === "string" ? sub.customer : sub.customer.id;
        await env.DB.prepare(
          "INSERT INTO subscriptions(user_id,stripe_customer,stripe_subscription,status,updated_at) VALUES(?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET stripe_customer=excluded.stripe_customer,stripe_subscription=excluded.stripe_subscription,status=excluded.status,updated_at=excluded.updated_at WHERE excluded.updated_at>=subscriptions.updated_at",
        )
          .bind(userId, customer, sub.id, status, event.created)
          .run();
      }
    }
    return respond({ received: true });
  }
  const user = await userFor(request, env);
  if (!user)
    return respond(
      { error: "Sign in to manage your subscription", code: "AUTH_REQUIRED" },
      401,
    );
  if (!env.STRIPE_SECRET_KEY || !env.STRIPE_WEBHOOK_SECRET)
    return respond(
      {
        error: "Subscriptions are not available yet. Please check back soon.",
        code: "BILLING_UNAVAILABLE",
      },
      503,
    );
  if (request.method !== "POST")
    return respond({ error: "Method not allowed" }, 405);
  const stripe = stripeClient(env),
    origin = new URL(request.url).origin;
  const current = await env.DB.prepare(
    "SELECT stripe_customer,status FROM subscriptions WHERE user_id=?",
  )
    .bind(user.id)
    .first<{ stripe_customer: string | null; status: string }>();
  if (path === "portal") {
    if (!current?.stripe_customer)
      return respond({ error: "No billing account yet" }, 400);
    const portal = await stripe.billingPortal.sessions.create({
      customer: current.stripe_customer,
      return_url: `${origin}/lacrosse/#dashboard`,
    });
    return respond({ url: portal.url });
  }
  if (path !== "checkout") return respond({ error: "Not found" }, 404);
  if (current?.status === "active")
    return respond(
      {
        error:
          "You already have an active subscription. Use Manage subscription.",
      },
      409,
    );
  const customer =
    current?.stripe_customer ??
    (
      await stripe.customers.create(
        { email: user.email, metadata: { user_id: user.id } },
        { idempotencyKey: `customer-${user.id}` },
      )
    ).id;
  await env.DB.prepare(
    "INSERT INTO subscriptions(user_id,stripe_customer,status) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET stripe_customer=excluded.stripe_customer",
  )
    .bind(user.id, customer, "inactive")
    .run();
  const checkout = await stripe.checkout.sessions.create(
    {
      mode: "subscription",
      ui_mode: "hosted_page",
      billing_address_collection: "auto",
      phone_number_collection: { enabled: false },
      automatic_tax: { enabled: false },
      allow_promotion_codes: false,
      payment_method_collection: "always",
      submit_type: "auto",
      name_collection: {
        individual: { enabled: true },
        business: { enabled: true, optional: true },
      },
      saved_payment_method_options: { payment_method_save: "enabled" },
      integration_identifier: "hosted_mobile_app_0001",
      origin_context: "mobile_app",
      customer,
      client_reference_id: user.id,
      subscription_data: { metadata: { user_id: user.id } },
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: "usd",
            unit_amount: 2999,
            recurring: { interval: "month" },
            product_data: {
              name: "Lacrosse Stats Pro",
              description: "Unlimited game and season spreadsheet downloads",
            },
          },
        },
      ],
      success_url: `${origin}/lacrosse/?billing=success#dashboard`,
      cancel_url: `${origin}/lacrosse/?billing=cancelled#dashboard`,
    },
    {
      // Give repeated clicks and network retries the same Checkout session.
      idempotencyKey: `checkout-2999-studio-v3-${user.id}-${Math.floor(Date.now() / 1800000)}`,
    },
  );
  return respond({ url: checkout.url });
}
