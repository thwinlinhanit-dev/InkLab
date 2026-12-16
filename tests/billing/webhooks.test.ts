import { describe, it, expect } from "vitest";
import crypto from "node:crypto";
import {
  DEFAULT_WEBHOOK_TOLERANCE_MS,
  parseCreditProductMap,
  resolvePolarPurchase,
  resolveStripePurchase,
  verifyPolarWebhook,
  verifyStripeWebhook,
} from "../../src/billing/webhooks.ts";

const NOW_SEC = 1_800_000_000;
const NOW_MS = NOW_SEC * 1000;

function signPolar(rawBody: string, id: string, timestamp: string, secretBytes: Buffer): string {
  return crypto
    .createHmac("sha256", secretBytes)
    .update(`${id}.${timestamp}.${rawBody}`, "utf8")
    .digest("base64");
}

function signStripe(rawBody: string, timestamp: string, secret: string): string {
  return crypto.createHmac("sha256", secret).update(`${timestamp}.${rawBody}`, "utf8").digest("hex");
}

describe("Polar webhook verification", () => {
  const baseSecretBytes = Buffer.from("polar-test-signing-secret");
  const secret = `polar_whs_${baseSecretBytes.toString("base64")}`;
  const rawBody = JSON.stringify({ type: "order.paid", id: "evt_polar_1", data: { id: "order_1" } });
  const headersFor = (body = rawBody, id = "msg_1", ts = String(NOW_SEC)) => ({
    "webhook-id": id,
    "webhook-timestamp": ts,
    "webhook-signature": `v1,${signPolar(body, id, ts, baseSecretBytes)}`,
  });

  it("accepts a correctly signed event and parses the JSON body", () => {
    const result = verifyPolarWebhook({
      rawBody,
      headers: headersFor(),
      secret,
      nowMs: NOW_MS,
    });
    expect(result.valid).toBe(true);
    expect(result.event).toMatchObject({ type: "order.paid", id: "evt_polar_1" });
  });

  it("accepts multiple signature candidates and case-insensitive header names", () => {
    const valid = signPolar(rawBody, "msg_1", String(NOW_SEC), baseSecretBytes);
    const result = verifyPolarWebhook({
      rawBody,
      headers: {
        "Webhook-Id": "msg_1",
        "Webhook-Timestamp": String(NOW_SEC),
        "Webhook-Signature": `v1,bm90LWEtcmVhbC1zaWduYXR1cmU= v1,${valid}`,
      },
      secret,
      nowMs: NOW_MS,
    });
    expect(result.valid).toBe(true);
  });

  it("rejects tampered bodies, signatures, stale timestamps and missing headers", () => {
    expect(
      verifyPolarWebhook({ rawBody: rawBody.replace("order_1", "order_2"), headers: headersFor(), secret, nowMs: NOW_MS }),
    ).toMatchObject({ valid: false, reason: "Invalid Polar webhook signature.", event: null });

    expect(
      verifyPolarWebhook({
        rawBody,
        headers: { ...headersFor(), "webhook-timestamp": String(NOW_SEC + 1) },
        secret,
        nowMs: NOW_MS + 2000,
      }),
    ).toMatchObject({ valid: false, reason: "Invalid Polar webhook signature." });

    expect(
      verifyPolarWebhook({
        rawBody,
        headers: headersFor(rawBody, "msg_1", String(NOW_SEC - 1)),
        secret,
        nowMs: NOW_MS + DEFAULT_WEBHOOK_TOLERANCE_MS + 1000,
      }),
    ).toMatchObject({ valid: false, reason: "Polar webhook timestamp outside tolerance." });

    expect(verifyPolarWebhook({ rawBody, headers: {}, secret, nowMs: NOW_MS })).toMatchObject({
      valid: false,
      reason: "Missing Polar webhook signature headers.",
    });
    expect(verifyPolarWebhook({ rawBody, headers: headersFor(), secret: "", nowMs: NOW_MS })).toMatchObject({
      valid: false,
      reason: "Missing Polar webhook secret.",
    });
    expect(
      verifyPolarWebhook({ rawBody, headers: { ...headersFor(), "webhook-timestamp": "abc" }, secret, nowMs: NOW_MS }),
    ).toMatchObject({ valid: false, reason: "Invalid Polar webhook timestamp." });
  });

  it("rejects correctly signed but malformed JSON", () => {
    const badBody = "{not-json";
    const result = verifyPolarWebhook({
      rawBody: badBody,
      headers: headersFor(badBody),
      secret,
      nowMs: NOW_MS,
    });
    expect(result).toMatchObject({ valid: false, reason: "Malformed Polar webhook JSON.", event: null });
  });
});

describe("Stripe webhook verification", () => {
  const secret = "whsec_stripe_test_secret";
  const rawBody = JSON.stringify({
    id: "evt_stripe_1",
    type: "checkout.session.completed",
    data: { object: { id: "cs_1" } },
  });
  const headerFor = (body = rawBody, ts = String(NOW_SEC)) =>
    `t=${ts},v1=${signStripe(body, ts, secret)}`;

  it("accepts a valid Stripe-Signature header with multiple v1 signatures", () => {
    const valid = signStripe(rawBody, String(NOW_SEC), secret);
    const result = verifyStripeWebhook({
      rawBody,
      headers: { "Stripe-Signature": `t=${NOW_SEC},v1=deadbeef,v1=${valid}` },
      secret,
      nowMs: NOW_MS,
    });
    expect(result.valid).toBe(true);
    expect(result.event).toMatchObject({ id: "evt_stripe_1" });
  });

  it("rejects tampered payloads, invalid signatures, stale timestamps and missing headers", () => {
    expect(
      verifyStripeWebhook({ rawBody: rawBody + " ", headers: { "stripe-signature": headerFor() }, secret, nowMs: NOW_MS }),
    ).toMatchObject({ valid: false, reason: "Invalid Stripe webhook signature." });
    expect(
      verifyStripeWebhook({ rawBody, headers: { "stripe-signature": headerFor() }, secret: "whsec_wrong", nowMs: NOW_MS }),
    ).toMatchObject({ valid: false, reason: "Invalid Stripe webhook signature." });
    expect(
      verifyStripeWebhook({ rawBody, headers: { "stripe-signature": headerFor(rawBody, String(NOW_SEC - 1000)) }, secret, nowMs: NOW_MS }),
    ).toMatchObject({ valid: false, reason: "Stripe webhook timestamp outside tolerance." });
    expect(verifyStripeWebhook({ rawBody, headers: {}, secret, nowMs: NOW_MS })).toMatchObject({
      valid: false,
      reason: "Missing Stripe-Signature header.",
    });
    expect(verifyStripeWebhook({ rawBody, headers: { "stripe-signature": "v1=abc" }, secret, nowMs: NOW_MS })).toMatchObject({
      valid: false,
      reason: "Malformed Stripe-Signature header.",
    });
    expect(verifyStripeWebhook({ rawBody, headers: { "stripe-signature": headerFor() }, secret: "", nowMs: NOW_MS })).toMatchObject({
      valid: false,
      reason: "Missing Stripe webhook secret.",
    });
  });

  it("rejects correctly signed malformed JSON", () => {
    const badBody = "[]";
    const result = verifyStripeWebhook({
      rawBody: badBody,
      headers: { "stripe-signature": headerFor(badBody) },
      secret,
      nowMs: NOW_MS,
    });
    expect(result).toMatchObject({ valid: false, reason: "Malformed Stripe webhook JSON.", event: null });
  });
});

describe("Server-authoritative purchase resolution", () => {
  it("parses product/price credit maps safely", () => {
    expect(parseCreditProductMap(undefined)).toEqual({});
    expect(parseCreditProductMap("{oops")).toEqual({});
    expect(parseCreditProductMap("[1,2,3]")).toEqual({});
    expect(
      parseCreditProductMap(
        JSON.stringify({ prod_a: 25000, prod_b: "1500.9", zero: 0, negative: -10, bogus: "abc", empty: "" }),
      ),
    ).toEqual({ prod_a: 25000, prod_b: 1500 });
  });

  it("grants only mapped/verified Polar order.paid amounts and ignores client metadata credits", () => {
    const event = {
      type: "order.paid",
      id: "evt_p1",
      data: {
        totalAmount: 1000,
        productId: "prod_a",
        metadata: { userId: "user_1", credits: 99999999 },
      },
    };
    expect(resolvePolarPurchase(event, { prod_a: 250_000 })).toEqual({
      provider: "polar",
      eventId: "evt_p1",
      userId: "user_1",
      amountCents: 1000,
      millicredits: 250_000,
    });
    // Without a server mapping, credits derive from the verified order amount at $0.05/credit.
    expect(resolvePolarPurchase(event, {})).toEqual({
      provider: "polar",
      eventId: "evt_p1",
      userId: "user_1",
      amountCents: 1000,
      millicredits: 20_000,
    });
  });

  it("supports customer.externalId fallback, data.id fallback and mapped zero-total orders", () => {
    const event = {
      type: "order.paid",
      data: {
        id: "order_77",
        amount: 0,
        product: { id: "prod_free_grant" },
        customer: { externalId: "user_ext_9" },
        metadata: { userId: "bad user id!" },
      },
    };
    expect(resolvePolarPurchase(event, { prod_free_grant: 30_000 })).toEqual({
      provider: "polar",
      eventId: "order_77",
      userId: "user_ext_9",
      amountCents: 0,
      millicredits: 30_000,
    });
  });

  it("rejects non-paid Polar events, missing user ids and unpriceable orders", () => {
    expect(resolvePolarPurchase({ type: "order.created", id: "e", data: { totalAmount: 100, metadata: { userId: "u1" } } }, {})).toBeNull();
    expect(resolvePolarPurchase({ type: "order.paid", id: "e", data: { totalAmount: 100, metadata: { email: "a@b.com" } } }, {})).toBeNull();
    expect(resolvePolarPurchase({ type: "order.paid", id: "e", data: { metadata: { userId: "u1" }, totalAmount: 0 } }, {})).toBeNull();
    expect(resolvePolarPurchase({ type: "order.paid", data: { metadata: { userId: "u1" }, totalAmount: 100 } }, {})).toBeNull();
    const longId = "x".repeat(201);
    expect(resolvePolarPurchase({ type: "order.paid", id: longId, data: { metadata: { userId: "u1" }, totalAmount: 100 } }, {})).toBeNull();
  });

  it("resolves paid Stripe checkout sessions", () => {
    const event = {
      id: "evt_s1",
      type: "checkout.session.completed",
      data: {
        object: {
          payment_status: "paid",
          amount_total: 1000,
          metadata: { userId: "user_2", credits: 9999999 },
        },
      },
    };
    expect(resolveStripePurchase(event, {})).toEqual({
      provider: "stripe",
      eventId: "evt_s1",
      userId: "user_2",
      amountCents: 1000,
      millicredits: 20_000,
    });

    expect(
      resolveStripePurchase(
        {
          id: "evt_s2",
          type: "checkout.session.completed",
          data: { object: { payment_status: "paid", amount_total: 250, client_reference_id: "user_ref" } },
        },
        {},
      ),
    ).toEqual({ provider: "stripe", eventId: "evt_s2", userId: "user_ref", amountCents: 250, millicredits: 5_000 });
  });

  it("rejects unpaid/incomplete Stripe checkout sessions and invalid user ids", () => {
    const base = { id: "evt_s", type: "checkout.session.completed" };
    expect(resolveStripePurchase({ ...base, data: { object: { payment_status: "unpaid", amount_total: 100, metadata: { userId: "u1" } } } }, {})).toBeNull();
    expect(resolveStripePurchase({ ...base, data: { object: { amount_total: 100, metadata: { userId: "u1" } } } }, {})).toBeNull();
    expect(resolveStripePurchase({ ...base, data: { object: { payment_status: "paid", amount_total: 100, metadata: { userId: "not valid!" } } } }, {})).toBeNull();
    expect(resolveStripePurchase({ id: "", type: "checkout.session.completed", data: { object: {} } }, {})).toBeNull();
  });

  it("resolves paid subscription invoices using server price mappings", () => {
    const event = {
      id: "evt_inv_1",
      type: "invoice.paid",
      data: {
        object: {
          amount_paid: 500,
          subscription_details: { metadata: { userId: "user_sub" } },
          lines: { data: [{ pricing: { price_details: { price: "price_pro" } } }] },
        },
      },
    };
    expect(resolveStripePurchase(event, { price_pro: 12_345 })).toEqual({
      provider: "stripe",
      eventId: "evt_inv_1",
      userId: "user_sub",
      amountCents: 500,
      millicredits: 12_345,
    });
    // Direct string price id on the line item, unmapped -> computed from amount paid.
    const directPrice = {
      id: "evt_inv_2",
      type: "invoice.paid",
      data: {
        object: {
          amount_paid: 500,
          metadata: { userId: "user_sub" },
          lines: { data: [{ price: "price_other" }] },
        },
      },
    };
    expect(resolveStripePurchase(directPrice, {})).toEqual({
      provider: "stripe",
      eventId: "evt_inv_2",
      userId: "user_sub",
      amountCents: 500,
      millicredits: 10_000,
    });
    expect(resolveStripePurchase({ ...event, type: "invoice.payment_failed" }, { price_pro: 1 })).toBeNull();
    expect(resolveStripePurchase({ ...event, data: { object: { ...event.data.object, subscription_details: {} } } }, {})).toBeNull();
  });
});
