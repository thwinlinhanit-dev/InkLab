import crypto from "node:crypto";
import { calculatePurchaseMillicredits } from "./credit-math.ts";

/**
 * Pure webhook verification + purchase-intent resolution for Polar and Stripe.
 * Signatures are always verified against the exact raw request body before any
 * JSON parsing. Purchase amounts come from server-side price metadata or the
 * verified provider amount — never from client-supplied metadata credits.
 */

const USER_ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;
export const DEFAULT_WEBHOOK_TOLERANCE_MS = 5 * 60 * 1000;

export interface WebhookVerification<T = Record<string, unknown>> {
  valid: boolean;
  reason?: string;
  event: T | null;
}

export interface PurchaseGrantIntent {
  provider: "polar" | "stripe";
  eventId: string;
  userId: string;
  amountCents: number;
  millicredits: number;
}

function headerValue(
  headers: Record<string, string | string[] | undefined>,
  name: string,
): string {
  const matchKey = Object.keys(headers).find((key) => key.toLowerCase() === name.toLowerCase());
  const raw = matchKey ? headers[matchKey] : undefined;
  return Array.isArray(raw) ? (raw[0] ?? "") : (raw ?? "");
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length || bufA.length === 0) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function parseJsonObject(raw: string): Record<string, unknown> | null {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/**
 * Polar signs webhooks using the Standard Webhooks scheme:
 * `polar_whs_<base64secret>` (or `whsec_<base64secret>`), with headers
 * `webhook-id`, `webhook-timestamp`, and `webhook-signature: v1,<base64> ...`.
 */
export function verifyPolarWebhook(params: {
  rawBody: string;
  headers: Record<string, string | string[] | undefined>;
  secret: string;
  nowMs?: number;
  toleranceMs?: number;
}): WebhookVerification {
  const secret = params.secret?.trim() ?? "";
  if (!secret) return { valid: false, reason: "Missing Polar webhook secret.", event: null };

  const id = headerValue(params.headers, "webhook-id");
  const timestamp = headerValue(params.headers, "webhook-timestamp");
  const signatureHeader = headerValue(params.headers, "webhook-signature");
  if (!id || !timestamp || !signatureHeader) {
    return { valid: false, reason: "Missing Polar webhook signature headers.", event: null };
  }
  const timestampSec = Number(timestamp);
  if (!Number.isFinite(timestampSec) || !/^\d+$/.test(timestamp)) {
    return { valid: false, reason: "Invalid Polar webhook timestamp.", event: null };
  }
  const tolerance = params.toleranceMs ?? DEFAULT_WEBHOOK_TOLERANCE_MS;
  const now = params.nowMs ?? Date.now();
  if (Math.abs(now - timestampSec * 1000) > tolerance) {
    return { valid: false, reason: "Polar webhook timestamp outside tolerance.", event: null };
  }

  const signedContent = `${id}.${timestamp}.${params.rawBody}`;
  const candidates: Buffer[] = [];
  const stripped = secret.replace(/^(polar_whs_|whsec_)/, "");
  try {
    const decoded = Buffer.from(stripped, "base64");
    if (decoded.length > 0) candidates.push(decoded);
  } catch {
    // Fall through to raw secret bytes.
  }
  candidates.push(Buffer.from(stripped, "utf8"));
  candidates.push(Buffer.from(secret, "utf8"));

  const expectedBase64 = candidates.map((key) =>
    crypto.createHmac("sha256", key).update(signedContent, "utf8").digest("base64"),
  );
  const provided = signatureHeader
    .split(/\s+/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => (part.includes(",") ? part.slice(part.indexOf(",") + 1) : part));
  const signatureValid = provided.some((sig) => expectedBase64.some((expected) => safeEqual(sig, expected)));
  if (!signatureValid) {
    return { valid: false, reason: "Invalid Polar webhook signature.", event: null };
  }

  const event = parseJsonObject(params.rawBody);
  if (!event) return { valid: false, reason: "Malformed Polar webhook JSON.", event: null };
  return { valid: true, event };
}

/**
 * Stripe signs webhooks with `Stripe-Signature: t=<unix>,v1=<hex>[,v1=...]`
 * over `${t}.${rawBody}` using HMAC-SHA256 and the endpoint secret.
 */
export function verifyStripeWebhook(params: {
  rawBody: string;
  headers: Record<string, string | string[] | undefined>;
  secret: string;
  nowMs?: number;
  toleranceMs?: number;
}): WebhookVerification {
  const secret = params.secret?.trim() ?? "";
  if (!secret) return { valid: false, reason: "Missing Stripe webhook secret.", event: null };
  const header = headerValue(params.headers, "stripe-signature");
  if (!header) return { valid: false, reason: "Missing Stripe-Signature header.", event: null };

  let timestamp: string | null = null;
  const signatures: string[] = [];
  for (const part of header.split(",")) {
    const [key, ...rest] = part.trim().split("=");
    const value = rest.join("=");
    if (key === "t") timestamp = value;
    if (key === "v1" && value) signatures.push(value);
  }
  if (!timestamp || !/^\d+$/.test(timestamp) || signatures.length === 0) {
    return { valid: false, reason: "Malformed Stripe-Signature header.", event: null };
  }
  const tolerance = params.toleranceMs ?? DEFAULT_WEBHOOK_TOLERANCE_MS;
  const now = params.nowMs ?? Date.now();
  if (Math.abs(now - Number(timestamp) * 1000) > tolerance) {
    return { valid: false, reason: "Stripe webhook timestamp outside tolerance.", event: null };
  }
  const expected = crypto
    .createHmac("sha256", secret)
    .update(`${timestamp}.${params.rawBody}`, "utf8")
    .digest("hex");
  if (!signatures.some((sig) => safeEqual(sig, expected))) {
    return { valid: false, reason: "Invalid Stripe webhook signature.", event: null };
  }
  const event = parseJsonObject(params.rawBody);
  if (!event) return { valid: false, reason: "Malformed Stripe webhook JSON.", event: null };
  return { valid: true, event };
}

/** Parses a `{ "<product-or-price-id>": millicredits }` JSON env value safely. */
export function parseCreditProductMap(raw: string | undefined): Record<string, number> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    const source = asRecord(parsed) ?? {};
    const result: Record<string, number> = {};
    for (const [key, value] of Object.entries(source)) {
      const n = Number(value);
      if (key && Number.isFinite(n) && n > 0) result[key] = Math.floor(n);
    }
    return result;
  } catch {
    return {};
  }
}

function isValidUserId(value: unknown): value is string {
  return typeof value === "string" && USER_ID_PATTERN.test(value) && value.length <= 128;
}

function resolveAmount(
  mappedMillicredits: number | undefined,
  amountCents: number,
): { amountCents: number; millicredits: number } | null {
  const safeCents = Math.floor(amountCents);
  if (Number.isFinite(safeCents) && safeCents > 0) {
    return {
      amountCents: safeCents,
      millicredits:
        mappedMillicredits && mappedMillicredits > 0
          ? mappedMillicredits
          : calculatePurchaseMillicredits(safeCents),
    };
  }
  if (mappedMillicredits && mappedMillicredits > 0) {
    return { amountCents: 0, millicredits: mappedMillicredits };
  }
  return null;
}

/**
 * Resolves a verified Polar event into a server-authoritative purchase grant.
 * Only `order.paid` grants credits. Mapped product credits take precedence over
 * the order amount; arbitrary `metadata.credits` values are ignored.
 */
export function resolvePolarPurchase(
  event: Record<string, unknown>,
  productCredits: Record<string, number>,
): PurchaseGrantIntent | null {
  if (event.type !== "order.paid") return null;
  const data = asRecord(event.data);
  if (!data) return null;
  const metadata = asRecord(data.metadata) ?? {};
  const customer = asRecord(data.customer) ?? {};
  const customerMetadata = asRecord(data.customerMetadata) ?? {};
  const userId = [metadata.userId, customer.externalId, customerMetadata.userId].find(isValidUserId);
  if (!userId) return null;
  const eventIdRaw = typeof event.id === "string" ? event.id : data.id;
  if (typeof eventIdRaw !== "string" || !eventIdRaw || eventIdRaw.length > 200) return null;

  const productObj = asRecord(data.product);
  const productId =
    typeof data.productId === "string"
      ? data.productId
      : productObj && typeof productObj.id === "string"
        ? productObj.id
        : "";
  const mapped = productId ? productCredits[productId] : undefined;
  const amountCents = Number(data.totalAmount ?? data.amount ?? 0);
  const resolved = resolveAmount(mapped, amountCents);
  if (!resolved) return null;

  return {
    provider: "polar",
    eventId: eventIdRaw,
    userId,
    amountCents: resolved.amountCents,
    millicredits: resolved.millicredits,
  };
}

/**
 * Resolves a verified Stripe event into a server-authoritative purchase grant.
 * Supports one-off Checkout payments (`checkout.session.completed`) and paid
 * subscription invoices (`invoice.paid`).
 */
export function resolveStripePurchase(
  event: Record<string, unknown>,
  priceCredits: Record<string, number>,
): PurchaseGrantIntent | null {
  const eventId = typeof event.id === "string" ? event.id : "";
  if (!eventId || eventId.length > 200) return null;
  const data = asRecord(event.data);
  const obj = asRecord(data?.object);
  if (!obj) return null;

  if (event.type === "checkout.session.completed") {
    if (obj.payment_status !== "paid") return null;
    const metadata = asRecord(obj.metadata) ?? {};
    const userId = [metadata.userId, obj.client_reference_id].find(isValidUserId);
    if (!userId) return null;
    const resolved = resolveAmount(undefined, Number(obj.amount_total ?? 0));
    if (!resolved) return null;
    return {
      provider: "stripe",
      eventId,
      userId,
      amountCents: resolved.amountCents,
      millicredits: resolved.millicredits,
    };
  }

  if (event.type === "invoice.paid") {
    const subscriptionDetails = asRecord(obj.subscription_details) ?? {};
    const subMetadata = asRecord(subscriptionDetails.metadata) ?? {};
    const metadata = asRecord(obj.metadata) ?? {};
    const userId = [metadata.userId, subMetadata.userId].find(isValidUserId);
    if (!userId) return null;
    const lines = asRecord(obj.lines);
    const lineData = Array.isArray(lines?.data) ? (lines!.data as unknown[]) : [];
    const firstLine = asRecord(lineData[0]);
    const pricing = asRecord(firstLine?.pricing);
    const pricingDetails = asRecord(pricing?.price_details) ?? asRecord(pricing?.priceDetails);
    const price =
      asRecord(firstLine?.price) ??
      asRecord(pricing?.price_details) ??
      asRecord(pricing?.priceDetails);
    const nestedPrice = pricingDetails?.price;
    const priceId =
      (typeof price?.id === "string" && price.id) ||
      (typeof nestedPrice === "string" && nestedPrice) ||
      (asRecord(nestedPrice)?.id as string | undefined) ||
      (typeof firstLine?.price === "string" ? firstLine.price : "") ||
      "";
    const mapped = priceId ? priceCredits[priceId] : undefined;
    const resolved = resolveAmount(mapped, Number(obj.amount_paid ?? 0));
    if (!resolved) return null;
    return {
      provider: "stripe",
      eventId,
      userId,
      amountCents: resolved.amountCents,
      millicredits: resolved.millicredits,
    };
  }

  return null;
}
