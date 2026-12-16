import "dotenv/config";
import crypto from "node:crypto";
import fs from "node:fs";
import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import { z } from "zod";
import { Modality } from "@google/genai";
import { LAB_IDS, TopicSchema } from "./src/curriculum/schema.ts";
import { getConfiguredLiveModel, getConfiguredModel, getGeminiAi } from "./src/ai/llm.ts";
import { generateExplainBeats } from "./src/ai/prompts/explain-beats.ts";
import { generateCustomTopic } from "./src/ai/prompts/generate-topic.ts";
import { generateSocraticHint } from "./src/ai/prompts/socratic-hint.ts";
import { gradeConceptualAnswer } from "./src/ai/prompts/grade-answer.ts";
import { synthesizeBeatSpeech, transcribeAudioClip } from "./src/ai/tts.ts";
import {
  InsufficientCreditsError,
  calculateActualMillicredits,
} from "./src/billing/credit-math.ts";
import {
  parseCreditProductMap,
  resolvePolarPurchase,
  resolveStripePurchase,
  verifyPolarWebhook,
  verifyStripeWebhook,
} from "./src/billing/webhooks.ts";
import {
  BEAT_SCHEMA_VERSION,
  BeatTimelineSchema,
  type Beat,
  type BeatTimeline,
} from "./src/engine/beat-schema.ts";
import {
  ensureServerUserProfile,
  getServerDocument,
  grantPurchaseCredits,
  refundServerCredits,
  reserveServerCredits,
  setServerDocument,
  settleServerCredits,
} from "./server/credits-server.ts";
import {
  computeExplanationCacheKey,
  computePromptVersion,
  createExplanationCache,
  isCacheableExplainRequest,
} from "./server/explanation-cache.ts";
import {
  getPublicShare,
  publishShare,
  revokeShare,
} from "./server/shares-server.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);

interface DecodedFirebaseToken {
  uid: string;
  email?: string;
  name?: string;
  picture?: string;
}

type AuthedRequest = express.Request & { authUser?: DecodedFirebaseToken };

function readFirebaseProjectId(): string {
  if (process.env.FIREBASE_PROJECT_ID) return process.env.FIREBASE_PROJECT_ID;
  try {
    const configPath = path.resolve(__dirname, "firebase-applet-config.json");
    const config = JSON.parse(fs.readFileSync(configPath, "utf-8")) as { projectId?: string };
    return config.projectId || "";
  } catch {
    return "";
  }
}

const FIREBASE_PROJECT_ID = readFirebaseProjectId();
const FIREBASE_CERTS_URL =
  "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";

let cachedFirebaseCerts: { certs: Record<string, string>; expiresAt: number } | null = null;

async function getFirebaseSigningCerts(): Promise<Record<string, string>> {
  if (cachedFirebaseCerts && cachedFirebaseCerts.expiresAt > Date.now()) {
    return cachedFirebaseCerts.certs;
  }
  const res = await fetch(FIREBASE_CERTS_URL);
  if (!res.ok) {
    throw new Error(`Unable to fetch Firebase signing certificates (${res.status}).`);
  }
  const certs = (await res.json()) as Record<string, string>;
  const cacheControl = res.headers.get("cache-control") || "";
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/);
  const maxAgeSeconds = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
  cachedFirebaseCerts = {
    certs,
    expiresAt: Date.now() + Math.max(60, maxAgeSeconds) * 1000,
  };
  return certs;
}

function decodeJwtJson<T>(segment: string): T {
  try {
    return JSON.parse(Buffer.from(segment, "base64url").toString("utf8")) as T;
  } catch {
    throw new Error("Malformed Firebase ID token segment.");
  }
}

export async function verifyFirebaseIdToken(idToken: string): Promise<DecodedFirebaseToken> {
  if (!FIREBASE_PROJECT_ID) {
    throw new Error("Firebase project ID is not configured on the server.");
  }
  const parts = idToken.split(".");
  if (parts.length !== 3) {
    throw new Error("Malformed Firebase ID token.");
  }
  const [encodedHeader, encodedPayload, encodedSignature] = parts;
  const header = decodeJwtJson<{ alg?: string; kid?: string }>(encodedHeader);
  if (header.alg !== "RS256" || !header.kid) {
    throw new Error("Unsupported Firebase ID token algorithm.");
  }

  const payload = decodeJwtJson<Record<string, unknown>>(encodedPayload);
  const nowSec = Math.floor(Date.now() / 1000);
  const expectedIssuer = `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`;

  if (payload.aud !== FIREBASE_PROJECT_ID) {
    throw new Error("Firebase ID token audience mismatch.");
  }
  if (payload.iss !== expectedIssuer) {
    throw new Error("Firebase ID token issuer mismatch.");
  }
  if (typeof payload.sub !== "string" || payload.sub.length === 0 || payload.sub.length > 128) {
    throw new Error("Firebase ID token subject is invalid.");
  }
  if (typeof payload.exp !== "number" || payload.exp <= nowSec) {
    throw new Error("Firebase ID token has expired.");
  }
  if (typeof payload.iat !== "number" || payload.iat > nowSec + 60) {
    throw new Error("Firebase ID token issued-at time is invalid.");
  }
  if (typeof payload.auth_time !== "number" || payload.auth_time > nowSec + 60) {
    throw new Error("Firebase ID token auth_time is invalid.");
  }

  const certs = await getFirebaseSigningCerts();
  const cert = certs[header.kid];
  if (!cert) {
    throw new Error("Firebase ID token signing key is unknown.");
  }
  const verifier = crypto.createVerify("RSA-SHA256");
  verifier.update(`${encodedHeader}.${encodedPayload}`);
  verifier.end();
  const validSignature = verifier.verify(
    crypto.createPublicKey(cert),
    Buffer.from(encodedSignature, "base64url"),
  );
  if (!validSignature) {
    throw new Error("Firebase ID token signature is invalid.");
  }

  return {
    uid: payload.sub,
    email: typeof payload.email === "string" ? payload.email : undefined,
    name: typeof payload.name === "string" ? payload.name : undefined,
    picture: typeof payload.picture === "string" ? payload.picture : undefined,
  };
}

function isAnonLocalAiAllowed(): boolean {
  return process.env.ALLOW_ANON_LOCAL_AI === "true" && process.env.NODE_ENV !== "production";
}

async function requireFirebaseAuth(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction,
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    if (isAnonLocalAiAllowed()) {
      next();
      return;
    }
    res.status(401).json({ error: "Authentication required. Please sign in to use AI features." });
    return;
  }

  const idToken = authHeader.slice("Bearer ".length).trim();
  try {
    const decoded = await verifyFirebaseIdToken(idToken);
    (req as AuthedRequest).authUser = decoded;
    next();
  } catch (error) {
    const message = error instanceof Error ? error.message : "Invalid authentication token.";
    console.warn("Rejected Firebase ID token:", message);
    res.status(401).json({ error: "Invalid or expired authentication token." });
  }
}

function getAuthUser(req: express.Request): DecodedFirebaseToken | null {
  return (req as AuthedRequest).authUser ?? null;
}

function profileHint(user: DecodedFirebaseToken) {
  return { email: user.email, displayName: user.name };
}

const LabSnapshotSchema = z.object({
  labId: z.string(),
  summaryText: z.string(),
  structuredState: z.record(z.string(), z.unknown()),
  lastUserAction: z.string().optional(),
  error: z.string().nullable().optional(),
});

const ExplainRequestSchema = z.object({
  topic: TopicSchema,
  question: z.string().min(1).max(500),
  labSnapshot: LabSnapshotSchema,
  withVoice: z.boolean().default(true),
  imageAttached: z.boolean().optional(),
});

const HintRequestSchema = z.object({
  topic: TopicSchema,
  labSnapshot: LabSnapshotSchema,
  learnerNote: z.string().max(300).optional(),
});

const GradeRequestSchema = z.object({
  topic: TopicSchema,
  question: z.string().min(1).max(500),
  answer: z.string().min(1).max(800),
  rubric: z.string().max(600).optional(),
  sampleAnswer: z.string().max(500).optional(),
});

const SttRequestSchema = z.object({
  audioBase64: z.string().min(10),
  mimeType: z.string().default("audio/webm"),
});

const GenerateTopicRequestSchema = z.object({
  prompt: z.string().min(3).max(300),
  preferredLabId: z.enum(LAB_IDS).optional(),
  existingTopicIds: z.array(z.string()).default([]),
  existingTopicSlugs: z.array(z.string()).default([]),
});

const LiveTokenRequestSchema = z.object({
  topic: TopicSchema,
});

const CheckoutRequestSchema = z.object({
  provider: z.enum(["polar", "stripe"]),
  packId: z.enum(["starter", "popular", "pro"]),
});

const ShareCreateRequestSchema = z.object({
  topicTitle: z.string().min(1).max(200),
  timeline: BeatTimelineSchema,
  initialLabSnapshot: LabSnapshotSchema.optional(),
});

const BILLING_PACKS = {
  starter: { label: "Starter Pack", envKey: "STARTER" },
  popular: { label: "Popular Pack", envKey: "POPULAR" },
  pro: { label: "Pro Pack", envKey: "PRO" },
} as const;

// Server-side explanation cache (in-memory + Firestore remote tier).
// Only default-state common questions are cached (see isCacheableExplainRequest).
const explanationCache = createExplanationCache({
  remote: {
    async get(key) {
      const doc = await getServerDocument(`explanation_cache/${key}`);
      if (!doc || typeof doc.payload !== "string") return null;
      const expiresAt = doc.expiresAt instanceof Date
        ? doc.expiresAt.getTime()
        : Date.parse(String(doc.expiresAt ?? ""));
      if (!Number.isFinite(expiresAt)) return null;
      return { payload: doc.payload, expiresAtMs: expiresAt };
    },
    async set(key, payload, expiresAt) {
      if (payload.length > 650_000) return;
      await setServerDocument(`explanation_cache/${key}`, {
        key,
        payload,
        schemaVersion: BEAT_SCHEMA_VERSION,
        expiresAt,
        updatedAt: new Date(),
      });
    },
  },
});

const LIVE_TOOL_DECLARATIONS = [
  {
    name: "apply_ink_actions",
    description:
      "Draw validated InkLab sketch primitives on the 1000x600 canvas. Each action must use a supported tool and include an id for draw tools.",
    parametersJsonSchema: {
      type: "object",
      properties: {
        actions: {
          type: "array",
          maxItems: 4,
          items: { type: "object", additionalProperties: true },
        },
      },
      required: ["actions"],
    },
  },
  {
    name: "run_lab_command",
    description: "Run a supported deterministic command in the learner's active lab.",
    parametersJsonSchema: {
      type: "object",
      properties: {
        action: { type: "string" },
        payload: { type: "object", additionalProperties: true },
      },
      required: ["action"],
    },
  },
];

const LIVE_SYSTEM_INSTRUCTION = `You are InkLab's optional live voice tutor. Keep answers short, accurate, and conversational.
When a sketch would help, call apply_ink_actions with 1-3 JSON objects matching InkLab's ink schema (try draw_box, draw_arrow, draw_circle, draw_text, highlight, strike_through; coordinates are on a 1000x600 canvas).
When changing the deterministic lab would help, call run_lab_command with a supported action and payload.
Never claim to place trades, access accounts, or reveal secrets.`;

function sendSse(res: express.Response, event: string, data: unknown): void {
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

function isCacheableRequest(params: {
  topic: z.infer<typeof TopicSchema>;
  question: string;
  labSnapshot: z.infer<typeof LabSnapshotSchema>;
  imageAttached?: boolean;
}): boolean {
  return isCacheableExplainRequest({
    topic: params.topic,
    question: params.question,
    labSnapshot: params.labSnapshot,
    imageAttached: params.imageAttached,
  });
}

function getPromptVersion(): string {
  return computePromptVersion(getConfiguredModel());
}

function cacheKeyFor(params: {
  topicId: string;
  question: string;
  labSnapshot: Pick<z.infer<typeof LabSnapshotSchema>, "structuredState" | "lastUserAction">;
}): string {
  return computeExplanationCacheKey({
    topicId: params.topicId,
    question: params.question,
    labSnapshot: params.labSnapshot,
    promptVersion: getPromptVersion(),
  });
}

async function cacheTimelineIfAllowed(params: {
  cacheable: boolean;
  withVoice: boolean;
  key: string;
  timeline: BeatTimeline;
}): Promise<void> {
  if (!params.cacheable || !params.withVoice) return;
  const full = JSON.stringify(params.timeline);
  if (full.length <= 650_000) {
    await explanationCache.set(params.key, params.timeline);
    return;
  }
  // If audio would exceed the cache document budget, cache text-only beats so
  // the replay still hits the cache with timer-based playback.
  const textOnly: BeatTimeline = {
    lessonTitle: params.timeline.lessonTitle,
    beats: params.timeline.beats.map((beat) => {
      const { audioBase64: _a, audioMimeType: _m, ...rest } = beat;
      return rest;
    }),
  };
  await explanationCache.set(params.key, textOnly);
}

async function handlePolarWebhook(req: express.Request, res: express.Response): Promise<void> {
  const rawBody = Buffer.isBuffer(req.body) ? req.body.toString("utf8") : String(req.body ?? "");
  const verification = verifyPolarWebhook({
    rawBody,
    headers: req.headers,
    secret: process.env.POLAR_WEBHOOK_SECRET || "",
  });
  if (!verification.valid || !verification.event) {
    res.status(401).json({ error: verification.reason || "Invalid Polar webhook signature." });
    return;
  }
  try {
    const intent = resolvePolarPurchase(
      verification.event,
      parseCreditProductMap(process.env.POLAR_PRODUCT_CREDITS_JSON),
    );
    if (!intent) {
      res.json({ received: true, ignored: true });
      return;
    }
    const grant = await grantPurchaseCredits({
      userId: intent.userId,
      provider: "polar",
      eventId: intent.eventId,
      requestedMillicredits: intent.millicredits,
      amountCents: intent.amountCents,
    });
    res.json({
      received: true,
      alreadyProcessed: grant.alreadyProcessed,
      creditedMillicredits: grant.creditedMillicredits,
      ledgerId: grant.ledgerId,
    });
  } catch (error) {
    console.error("Polar webhook processing failed:", error);
    res.status(500).json({ error: "Unable to process verified Polar webhook." });
  }
}

async function handleStripeWebhook(req: express.Request, res: express.Response): Promise<void> {
  const rawBody = Buffer.isBuffer(req.body) ? req.body.toString("utf8") : String(req.body ?? "");
  const verification = verifyStripeWebhook({
    rawBody,
    headers: req.headers,
    secret: process.env.STRIPE_WEBHOOK_SECRET || "",
  });
  if (!verification.valid || !verification.event) {
    res.status(401).json({ error: verification.reason || "Invalid Stripe webhook signature." });
    return;
  }
  try {
    const intent = resolveStripePurchase(
      verification.event,
      parseCreditProductMap(process.env.STRIPE_PRICE_CREDITS_JSON),
    );
    if (!intent) {
      res.json({ received: true, ignored: true });
      return;
    }
    const grant = await grantPurchaseCredits({
      userId: intent.userId,
      provider: "stripe",
      eventId: intent.eventId,
      requestedMillicredits: intent.millicredits,
      amountCents: intent.amountCents,
    });
    res.json({
      received: true,
      alreadyProcessed: grant.alreadyProcessed,
      creditedMillicredits: grant.creditedMillicredits,
      ledgerId: grant.ledgerId,
    });
  } catch (error) {
    console.error("Stripe webhook processing failed:", error);
    res.status(500).json({ error: "Unable to process verified Stripe webhook." });
  }
}

async function createCheckoutRedirect(params: {
  provider: "polar" | "stripe";
  packId: keyof typeof BILLING_PACKS;
  userId: string;
  email?: string;
}): Promise<{ url: string; provider: "polar" | "stripe"; packId: string }> {
  const envKey = BILLING_PACKS[params.packId].envKey;
  const origin = (process.env.APP_ORIGIN || "http://localhost:3000").replace(/\/$/, "");

  if (params.provider === "polar") {
    const token = process.env.POLAR_ACCESS_TOKEN;
    const productId = process.env[`POLAR_PRODUCT_ID_${envKey}`];
    if (!token || !productId) {
      throw new Error("Polar checkout is not configured on the server.");
    }
    const body: Record<string, unknown> = {
      products: [productId],
      success_url: `${origin}/tree?checkout=success`,
      metadata: { userId: params.userId },
      customer_external_id: params.userId,
    };
    if (params.email) body.customer_email = params.email;
    const res = await fetch("https://api.polar.sh/v1/checkouts/", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
    const payload = (await res.json().catch(() => ({}))) as { url?: string; detail?: string };
    if (!res.ok || !payload.url) {
      throw new Error(payload.detail || `Polar checkout creation failed (${res.status}).`);
    }
    return { url: payload.url, provider: "polar", packId: params.packId };
  }

  const secret = process.env.STRIPE_SECRET_KEY;
  const priceId = process.env[`STRIPE_PRICE_ID_${envKey}`];
  if (!secret || !priceId) {
    throw new Error("Stripe checkout is not configured on the server.");
  }
  const form = new URLSearchParams();
  form.set("mode", "payment");
  form.set("line_items[0][price]", priceId);
  form.set("line_items[0][quantity]", "1");
  form.set("success_url", `${origin}/tree?checkout=success`);
  form.set("cancel_url", `${origin}/tree?checkout=cancelled`);
  form.set("client_reference_id", params.userId);
  form.set("metadata[userId]", params.userId);
  if (params.email) form.set("customer_email", params.email);

  const res = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secret}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: form.toString(),
  });
  const payload = (await res.json().catch(() => ({}))) as {
    url?: string;
    error?: { message?: string };
  };
  if (!res.ok || !payload.url) {
    throw new Error(payload.error?.message || `Stripe checkout creation failed (${res.status}).`);
  }
  return { url: payload.url, provider: "stripe", packId: params.packId };
}

async function startServer() {
  const app = express();

  // Webhooks must see the exact raw bytes before JSON parsing.
  app.use("/api/webhooks/polar", express.raw({ type: "application/json", limit: "256kb" }));
  app.use("/api/webhooks/stripe", express.raw({ type: "application/json", limit: "256kb" }));
  app.use(express.json({ limit: "8mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, service: "inklab-server" });
  });

  app.post("/api/webhooks/polar", async (req, res) => {
    await handlePolarWebhook(req, res);
  });

  app.post("/api/webhooks/stripe", async (req, res) => {
    await handleStripeWebhook(req, res);
  });

  app.post("/api/account/sync", requireFirebaseAuth, async (req, res) => {
    const user = getAuthUser(req);
    if (!user) {
      // Explicit local-dev anonymous mode only.
      res.json({ balanceMillicredits: 0, anonymousLocal: true });
      return;
    }
    try {
      const balance = await ensureServerUserProfile(user.uid, profileHint(user));
      res.json({ balanceMillicredits: balance });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to sync account.";
      console.error("POST /api/account/sync error:", message);
      res.status(500).json({ error: message });
    }
  });

  app.post("/api/billing/checkout", requireFirebaseAuth, async (req, res) => {
    const parsed = CheckoutRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Choose a valid billing provider and credit pack." });
      return;
    }
    const user = getAuthUser(req);
    if (!user) {
      res.status(401).json({ error: "Sign in to purchase credits." });
      return;
    }
    try {
      const session = await createCheckoutRedirect({
        provider: parsed.data.provider,
        packId: parsed.data.packId,
        userId: user.uid,
        email: user.email,
      });
      res.json(session);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to start checkout.";
      const notConfigured = /not configured/i.test(message);
      res.status(notConfigured ? 503 : 502).json({ error: message });
    }
  });

  app.post("/api/topics/generate", requireFirebaseAuth, async (req, res) => {
    const parsed = GenerateTopicRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Please enter a topic idea (at least 3 characters)." });
      return;
    }

    try {
      const generated = await generateCustomTopic(parsed.data);
      res.json(generated);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to generate topic.";
      console.error("POST /api/topics/generate error:", message);
      res.status(502).json({ error: message });
    }
  });

  app.post("/api/tutor/explain", requireFirebaseAuth, async (req, res) => {
    const parsed = ExplainRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid explain request payload." });
      return;
    }

    const { topic, question, labSnapshot, withVoice, imageAttached } = parsed.data;
    const user = getAuthUser(req);
    const cacheable = isCacheableRequest({ topic, question, labSnapshot, imageAttached });
    const key = cacheKeyFor({ topicId: topic.id, question, labSnapshot });

    let cachedTimeline: BeatTimeline | null = null;
    if (cacheable) {
      cachedTimeline = await explanationCache.get(key).catch(() => null);
    }

    const startSse = () => {
      res.status(200);
      res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
      res.setHeader("Cache-Control", "no-cache, no-transform");
      res.setHeader("Connection", "keep-alive");
      res.setHeader("X-Accel-Buffering", "no");
      res.flushHeaders?.();
    };

    if (cachedTimeline) {
      startSse();
      const served: BeatTimeline = withVoice
        ? cachedTimeline
        : {
            lessonTitle: cachedTimeline.lessonTitle,
            beats: cachedTimeline.beats.map(({ audioBase64: _a, audioMimeType: _m, ...rest }) => rest),
          };
      sendSse(res, "lesson", { lessonTitle: served.lessonTitle, totalBeats: served.beats.length, cached: true });
      served.beats.forEach((beat, index) => {
        sendSse(res, "beat", { index, beat, lessonTitle: served.lessonTitle, totalBeats: served.beats.length, cached: true });
      });
      sendSse(res, "done", {
        timeline: served,
        usage: { inputChars: 0, outputChars: 0, ttsChars: 0 },
        cached: true,
      });
      res.end();
      return;
    }

    let ledgerId: string | null = null;
    let ledgerUserId: string | null = null;
    if (user) {
      try {
        const reservation = await reserveServerCredits({
          userId: user.uid,
          kind: "ai_explain",
          topicId: topic.id,
          estimatedMaxCost: 180,
          profile: profileHint(user),
        });
        ledgerId = reservation.ledgerId;
        ledgerUserId = user.uid;
      } catch (error) {
        const status = error instanceof InsufficientCreditsError ? error.statusCode : 500;
        const message = error instanceof Error ? error.message : "Unable to reserve credits.";
        res.status(status).json({ error: message });
        return;
      }
    }

    startSse();

    let settledOrRefunded = false;
    let clientClosed = false;
    let finished = false;

    const refund = async () => {
      if (settledOrRefunded || !ledgerId || !ledgerUserId) return;
      settledOrRefunded = true;
      await refundServerCredits(ledgerUserId, ledgerId).catch((refundError) => {
        console.error("Failed to refund explain reservation:", refundError);
      });
    };

    res.on("close", () => {
      if (!finished && !res.writableEnded) {
        clientClosed = true;
        void refund();
      }
    });

    try {
      const { timeline, inputChars, outputChars } = await generateExplainBeats({
        topic,
        question,
        labSnapshot,
        imageAttached,
      });

      let ttsChars = 0;
      sendSse(res, "lesson", {
        lessonTitle: timeline.lessonTitle,
        totalBeats: timeline.beats.length,
        cached: false,
      });

      const synthBeat = async (beat: Beat): Promise<Beat> => {
        if (!withVoice) return beat;
        const speech = await synthesizeBeatSpeech(beat.speech);
        // Only bill TTS when Gemini actually produced audio; keyless free
        // providers fall back to the browser's speech synthesis.
        if (speech.audioBase64) ttsChars += beat.speech.length;
        return {
          ...beat,
          audioBase64: speech.audioBase64,
          audioMimeType: speech.audioMimeType,
        };
      };

      const finalBeats: Beat[] = [];
      if (withVoice) {
        // Stream Beat 1 as soon as its single TTS clip is ready, then synthesize
        // remaining beats in parallel while the client is already playing Beat 1.
        const first = await synthBeat(timeline.beats[0]);
        finalBeats.push(first);
        if (!clientClosed) {
          sendSse(res, "beat", {
            index: 0,
            beat: first,
            lessonTitle: timeline.lessonTitle,
            totalBeats: timeline.beats.length,
            cached: false,
          });
        }
        const rest = await Promise.all(timeline.beats.slice(1).map((beat) => synthBeat(beat)));
        for (let i = 0; i < rest.length; i += 1) {
          finalBeats.push(rest[i]);
          if (!clientClosed) {
            sendSse(res, "beat", {
              index: i + 1,
              beat: rest[i],
              lessonTitle: timeline.lessonTitle,
              totalBeats: timeline.beats.length,
              cached: false,
            });
          }
        }
      } else {
        for (let i = 0; i < timeline.beats.length; i += 1) {
          const beat = timeline.beats[i];
          finalBeats.push(beat);
          if (!clientClosed) {
            sendSse(res, "beat", {
              index: i,
              beat,
              lessonTitle: timeline.lessonTitle,
              totalBeats: timeline.beats.length,
              cached: false,
            });
          }
        }
      }

      const finalTimeline: BeatTimeline = { lessonTitle: timeline.lessonTitle, beats: finalBeats };

      if (clientClosed) {
        finished = true;
        return;
      }

      const usage = { inputChars, outputChars, ttsChars };
      let credits:
        | { balanceMillicredits: number; chargedMillicredits: number; ledgerId: string }
        | undefined;

      if (ledgerUserId && ledgerId) {
        const actualCost = calculateActualMillicredits({
          kind: "ai_explain",
          inputChars,
          outputChars,
          ttsChars,
        });
        settledOrRefunded = true;
        const settled = await settleServerCredits(ledgerUserId, ledgerId, actualCost);
        credits = {
          balanceMillicredits: settled.nextBalance,
          chargedMillicredits: settled.settledCost,
          ledgerId,
        };
      }

      sendSse(res, "done", {
        timeline: finalTimeline,
        usage,
        cached: false,
        ...(credits ? { credits } : {}),
      });
      await cacheTimelineIfAllowed({
        cacheable,
        withVoice,
        key,
        timeline: finalTimeline,
      }).catch(() => {});
      finished = true;
      res.end();
    } catch (error) {
      if (!settledOrRefunded) {
        settledOrRefunded = true;
        if (ledgerUserId && ledgerId) {
          await refundServerCredits(ledgerUserId, ledgerId).catch((refundError) => {
            console.error("Failed to refund explain reservation:", refundError);
          });
        }
      }
      if (!clientClosed && !res.writableEnded) {
        const message = error instanceof Error ? error.message : "Failed to generate explanation.";
        console.error("POST /api/tutor/explain error:", message);
        sendSse(res, "error", {
          error: message,
          ...(error instanceof InsufficientCreditsError ? { statusCode: error.statusCode } : {}),
        });
      }
      finished = true;
      res.end();
    }
  });

  app.post("/api/tutor/grade", requireFirebaseAuth, async (req, res) => {
    const parsed = GradeRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid conceptual grading payload." });
      return;
    }
    const user = getAuthUser(req);
    let ledgerId: string | null = null;
    let ledgerUserId: string | null = null;
    try {
      if (user) {
        const reservation = await reserveServerCredits({
          userId: user.uid,
          kind: "ai_explain",
          topicId: parsed.data.topic.id,
          estimatedMaxCost: 90,
          profile: profileHint(user),
        });
        ledgerId = reservation.ledgerId;
        ledgerUserId = user.uid;
      }

      const { grade, inputChars, outputChars } = await gradeConceptualAnswer(parsed.data);
      let credits:
        | { balanceMillicredits: number; chargedMillicredits: number; ledgerId: string }
        | undefined;

      if (ledgerUserId && ledgerId) {
        const actualCost = calculateActualMillicredits({
          kind: "ai_explain",
          inputChars,
          outputChars,
          ttsChars: 0,
        });
        const settled = await settleServerCredits(ledgerUserId, ledgerId, actualCost);
        credits = {
          balanceMillicredits: settled.nextBalance,
          chargedMillicredits: settled.settledCost,
          ledgerId,
        };
      }

      res.json({
        grade,
        usage: { inputChars, outputChars, ttsChars: 0 },
        ...(credits ? { credits } : {}),
      });
    } catch (error) {
      if (ledgerUserId && ledgerId) {
        await refundServerCredits(ledgerUserId, ledgerId).catch((refundError) => {
          console.error("Failed to refund grading reservation:", refundError);
        });
      }
      if (error instanceof InsufficientCreditsError) {
        res.status(error.statusCode).json({ error: error.message });
        return;
      }
      const message = error instanceof Error ? error.message : "Failed to grade answer.";
      console.error("POST /api/tutor/grade error:", message);
      res.status(502).json({ error: message });
    }
  });

  app.post("/api/tutor/live-token", requireFirebaseAuth, async (req, res) => {
    const parsed = LiveTokenRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid live voice session payload." });
      return;
    }
    if (!process.env.GEMINI_API_KEY && !isAnonLocalAiAllowed()) {
      res.status(503).json({ error: "GEMINI_API_KEY is not configured on the server." });
      return;
    }
    const user = getAuthUser(req);
    let ledgerId: string | null = null;
    let ledgerUserId: string | null = null;
    try {
      if (user) {
        const reservation = await reserveServerCredits({
          userId: user.uid,
          kind: "ai_explain",
          topicId: parsed.data.topic.id,
          estimatedMaxCost: 60,
          profile: profileHint(user),
        });
        ledgerId = reservation.ledgerId;
        ledgerUserId = user.uid;
      }
      const now = Date.now();
      const expireTime = new Date(now + 30 * 60 * 1000).toISOString();
      const newSessionExpireTime = new Date(now + 60 * 1000).toISOString();
      const model = getConfiguredLiveModel();
      const token = await getGeminiAi().authTokens.create({
        config: {
          uses: 1,
          expireTime,
          newSessionExpireTime,
          liveConnectConstraints: {
            model,
            config: {
              responseModalities: [Modality.AUDIO],
              systemInstruction: {
                parts: [
                  {
                    text: `${LIVE_SYSTEM_INSTRUCTION}\nActive topic: ${parsed.data.topic.title} — ${parsed.data.topic.description}`,
                  },
                ],
              },
              tools: [{ functionDeclarations: LIVE_TOOL_DECLARATIONS }],
            },
          },
        },
      });
      if (!token.name) {
        throw new Error("Gemini did not return an ephemeral live token.");
      }

      let credits:
        | { balanceMillicredits: number; chargedMillicredits: number; ledgerId: string }
        | undefined;
      if (ledgerUserId && ledgerId) {
        const actualCost = calculateActualMillicredits({
          kind: "ai_explain",
          inputChars: 200,
          outputChars: 100,
          ttsChars: 0,
        });
        const settled = await settleServerCredits(ledgerUserId, ledgerId, actualCost);
        credits = {
          balanceMillicredits: settled.nextBalance,
          chargedMillicredits: settled.settledCost,
          ledgerId,
        };
      }

      res.json({
        token: token.name,
        model,
        expiresAt: expireTime,
        newSessionExpireAt: newSessionExpireTime,
        ...(credits ? { credits } : {}),
      });
    } catch (error) {
      if (ledgerUserId && ledgerId) {
        await refundServerCredits(ledgerUserId, ledgerId).catch((refundError) => {
          console.error("Failed to refund live token reservation:", refundError);
        });
      }
      if (error instanceof InsufficientCreditsError) {
        res.status(error.statusCode).json({ error: error.message });
        return;
      }
      const message = error instanceof Error ? error.message : "Failed to start live voice session.";
      console.error("POST /api/tutor/live-token error:", message);
      res.status(502).json({ error: message });
    }
  });

  app.post("/api/tutor/hint", requireFirebaseAuth, async (req, res) => {
    const parsed = HintRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid hint request payload." });
      return;
    }

    const user = getAuthUser(req);
    let ledgerId: string | null = null;
    let ledgerUserId: string | null = null;

    try {
      const { topic, labSnapshot, learnerNote } = parsed.data;

      if (user) {
        const reservation = await reserveServerCredits({
          userId: user.uid,
          kind: "ai_hint",
          topicId: topic.id,
          estimatedMaxCost: 60,
          profile: profileHint(user),
        });
        ledgerId = reservation.ledgerId;
        ledgerUserId = user.uid;
      }

      const { hint, inputChars, outputChars } = await generateSocraticHint({
        topic,
        labSnapshot,
        learnerNote,
      });

      const usage = { inputChars, outputChars, ttsChars: 0 };
      let credits:
        | { balanceMillicredits: number; chargedMillicredits: number; ledgerId: string }
        | undefined;

      if (ledgerUserId && ledgerId) {
        const actualCost = calculateActualMillicredits({
          kind: "ai_hint",
          inputChars,
          outputChars,
        });
        const settled = await settleServerCredits(ledgerUserId, ledgerId, actualCost);
        credits = {
          balanceMillicredits: settled.nextBalance,
          chargedMillicredits: settled.settledCost,
          ledgerId,
        };
      }

      res.json({ hint, usage, ...(credits ? { credits } : {}) });
    } catch (error) {
      if (ledgerUserId && ledgerId) {
        await refundServerCredits(ledgerUserId, ledgerId).catch((refundError) => {
          console.error("Failed to refund hint reservation:", refundError);
        });
      }
      if (error instanceof InsufficientCreditsError) {
        res.status(error.statusCode).json({ error: error.message });
        return;
      }
      const message = error instanceof Error ? error.message : "Failed to generate Socratic hint.";
      console.error("POST /api/tutor/hint error:", message);
      res.status(502).json({ error: message });
    }
  });

  app.post("/api/stt", requireFirebaseAuth, async (req, res) => {
    const parsed = SttRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid audio transcription payload." });
      return;
    }

    const user = getAuthUser(req);
    let ledgerId: string | null = null;
    let ledgerUserId: string | null = null;

    try {
      if (user) {
        const reservation = await reserveServerCredits({
          userId: user.uid,
          kind: "stt",
          topicId: "voice-transcribe",
          estimatedMaxCost: 50,
          profile: profileHint(user),
        });
        ledgerId = reservation.ledgerId;
        ledgerUserId = user.uid;
      }

      const text = await transcribeAudioClip(parsed.data.audioBase64, parsed.data.mimeType);
      const usage = {
        inputChars: Math.ceil(parsed.data.audioBase64.length / 40),
        outputChars: text.length,
        ttsChars: 0,
      };

      let credits:
        | { balanceMillicredits: number; chargedMillicredits: number; ledgerId: string }
        | undefined;

      if (ledgerUserId && ledgerId) {
        const actualCost = calculateActualMillicredits({
          kind: "stt",
          inputChars: usage.inputChars,
          outputChars: usage.outputChars,
        });
        const settled = await settleServerCredits(ledgerUserId, ledgerId, actualCost);
        credits = {
          balanceMillicredits: settled.nextBalance,
          chargedMillicredits: settled.settledCost,
          ledgerId,
        };
      }

      res.json({ text, usage, ...(credits ? { credits } : {}) });
    } catch (error) {
      if (ledgerUserId && ledgerId) {
        await refundServerCredits(ledgerUserId, ledgerId).catch((refundError) => {
          console.error("Failed to refund stt reservation:", refundError);
        });
      }
      if (error instanceof InsufficientCreditsError) {
        res.status(error.statusCode).json({ error: error.message });
        return;
      }
      const message = error instanceof Error ? error.message : "Audio transcription failed.";
      console.error("POST /api/stt error:", message);
      res.status(502).json({ error: message });
    }
  });

  app.post("/api/shares", requireFirebaseAuth, async (req, res) => {
    const user = getAuthUser(req);
    if (!user) {
      res.status(401).json({ error: "Sign in to publish a read-only sketch share link." });
      return;
    }
    const parsed = ShareCreateRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid share payload. Provide a bounded lesson timeline." });
      return;
    }
    try {
      const created = await publishShare({
        ownerUid: user.uid,
        topicTitle: parsed.data.topicTitle,
        timeline: parsed.data.timeline,
        initialLabSnapshot: parsed.data.initialLabSnapshot ?? null,
      });
      res.status(201).json({ shareId: created.shareId, url: created.url });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to publish share link.";
      const tooLarge = /too large/i.test(message);
      res.status(tooLarge ? 413 : 502).json({ error: message });
    }
  });

  app.delete("/api/shares/:shareId", requireFirebaseAuth, async (req, res) => {
    const user = getAuthUser(req);
    if (!user) {
      res.status(401).json({ error: "Sign in to revoke a sketch share link." });
      return;
    }
    const shareId = String(req.params.shareId ?? "");
    try {
      const result = await revokeShare(shareId, user.uid);
      if (result.status === "not_found") {
        res.status(404).json({ error: "Share link not found." });
        return;
      }
      if (result.status === "forbidden") {
        res.status(403).json({ error: "You may only revoke shares you published." });
        return;
      }
      res.json({ shareId, revoked: true, alreadyRevoked: result.status === "already_revoked" });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to revoke share link.";
      res.status(502).json({ error: message });
    }
  });

  app.get("/api/shares/:shareId", async (req, res) => {
    const shareId = String(req.params.shareId ?? "");
    try {
      const share = await getPublicShare(shareId);
      if (!share) {
        res.status(404).json({ error: "Share link not found or has been revoked." });
        return;
      }
      res.setHeader("Cache-Control", "no-store");
      res.json(share);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to load share link.";
      res.status(502).json({ error: message });
    }
  });

  // Unknown /api routes must return JSON instead of falling through to the SPA HTML shell.
  app.use("/api", (req, res) => {
    res.status(404).json({ error: "API endpoint not found.", path: req.originalUrl });
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`InkLab server running at http://0.0.0.0:${PORT}`);
  });
}

startServer();
