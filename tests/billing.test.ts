import { afterEach, describe, expect, it, vi } from "vitest";
import Stripe from "stripe";
import { billingRoute } from "../server/billing";
const user = { id: "billing-user", email: "billing@example.test" };
function fixture() {
  const writes: unknown[][] = [];
  const env = {
    STRIPE_SECRET_KEY: " sk_test_fixture ",
    STRIPE_WEBHOOK_SECRET: " whsec_fixture ",
    DB: {
      prepare(sql: string) {
        let values: unknown[] = [];
        return {
          bind(...args: unknown[]) {
            values = args;
            return this;
          },
          async first() {
            if (sql.includes("JOIN users")) return user;
            if (sql.startsWith("SELECT id FROM users")) return { id: user.id };
            return null;
          },
          async run() {
            writes.push(values);
            return { success: true };
          },
        };
      },
    },
  } as unknown as Env;
  return { env, writes };
}
afterEach(() => vi.restoreAllMocks());
describe("subscription billing", () => {
  it("creates a fixed $29.99 monthly subscription and reuses the checkout idempotency key", async () => {
    const { env } = fixture();
    const requests: { url: string; headers: Headers; body: URLSearchParams }[] =
      [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      requests.push({
        url,
        headers: new Headers(init?.headers),
        body: new URLSearchParams(String(init?.body ?? "")),
      });
      return Response.json(
        url.includes("checkout/sessions")
          ? {
              id: "cs_fixture",
              url: "https://checkout.stripe.com/c/pay/fixture",
            }
          : { id: "cus_fixture" },
      );
    });
    for (let n = 0; n < 2; n++) {
      const response = await billingRoute(
        new Request("https://avenyx.xyz/lacrosse/api/billing/checkout", {
          method: "POST",
          headers: { Cookie: "lacrosse_session=fixture" },
        }),
        env,
      );
      expect(response.status).toBe(200);
    }
    const checkout = requests.filter((r) =>
      r.url.includes("checkout/sessions"),
    );
    expect(checkout).toHaveLength(2);
    expect(checkout[0].body.get("mode")).toBe("subscription");
    expect(checkout[0].body.get("line_items[0][price_data][unit_amount]")).toBe(
      "2999",
    );
    expect(checkout[0].body.get("line_items[0][price_data][currency]")).toBe(
      "usd",
    );
    expect(
      checkout[0].body.get("line_items[0][price_data][recurring][interval]"),
    ).toBe("month");
    const configured: Record<string, string> = {
      ui_mode: "hosted_page",
      billing_address_collection: "auto",
      "phone_number_collection[enabled]": "false",
      "automatic_tax[enabled]": "false",
      allow_promotion_codes: "false",
      payment_method_collection: "always",
      submit_type: "auto",
      "name_collection[individual][enabled]": "true",
      "name_collection[business][enabled]": "true",
      "name_collection[business][optional]": "true",
      "saved_payment_method_options[payment_method_save]": "enabled",
      integration_identifier: "hosted_mobile_app_0001",
      origin_context: "mobile_app",
      customer: "cus_fixture",
      client_reference_id: user.id,
      "subscription_data[metadata][user_id]": user.id,
      success_url: "https://avenyx.xyz/lacrosse/?billing=success#dashboard",
      cancel_url: "https://avenyx.xyz/lacrosse/?billing=cancelled#dashboard",
    };
    for (const [key, value] of Object.entries(configured))
      expect(checkout[0].body.get(key), key).toBe(value);
    expect(checkout[0].headers.get("idempotency-key")).toBe(
      checkout[1].headers.get("idempotency-key"),
    );
    expect(checkout[0].headers.get("authorization")).toBe(
      "Bearer sk_test_fixture",
    );
  });
  it("does not grant access for an unsigned webhook", async () => {
    const { env, writes } = fixture();
    const response = await billingRoute(
      new Request("https://avenyx.xyz/lacrosse/api/billing/webhook", {
        method: "POST",
        body: JSON.stringify({ type: "checkout.session.completed" }),
      }),
      env,
    );
    expect(response.status).toBe(400);
    expect(writes).toHaveLength(0);
  });
  for (const status of ["active", "canceled", "past_due"]) {
    it(`uses Stripe's current ${status} state for a signed subscription event`, async () => {
      const { env, writes } = fixture();
      const payload = JSON.stringify({
        id: "evt_fixture",
        type: "customer.subscription.updated",
        created: Math.floor(Date.now() / 1000),
        data: { object: { id: "sub_fixture", status: "active" } },
      });
      const signature = await Stripe.webhooks.generateTestHeaderStringAsync({
        payload,
        secret: "whsec_fixture",
        cryptoProvider: Stripe.createSubtleCryptoProvider(),
      });
      vi.spyOn(globalThis, "fetch").mockResolvedValue(
        Response.json({
          id: "sub_fixture",
          status,
          customer: "cus_fixture",
          metadata: { user_id: user.id },
        }),
      );
      const response = await billingRoute(
        new Request("https://avenyx.xyz/lacrosse/api/billing/webhook", {
          method: "POST",
          headers: { "stripe-signature": signature },
          body: payload,
        }),
        env,
      );
      expect(response.status).toBe(200);
      expect(writes[0][3]).toBe(status === "active" ? "active" : "inactive");
    });
  }
});
