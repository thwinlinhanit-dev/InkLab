import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import crypto from "node:crypto";

type CreditsModule = typeof import("../../server/credits-server.ts");

interface StoredDoc {
  fields: Record<string, unknown>;
  updateTime: string;
}

const ENV_KEYS = [
  "FIREBASE_PROJECT_ID",
  "FIRESTORE_DATABASE_ID",
  "FIREBASE_SERVICE_ACCOUNT_JSON",
  "GOOGLE_SERVICE_ACCOUNT_JSON",
  "GOOGLE_APPLICATION_CREDENTIALS",
] as const;

let mod: CreditsModule;
let savedEnv: Record<string, string | undefined>;
let originalFetch: typeof fetch;
let docs: Map<string, StoredDoc>;
let commits: Array<{ writes: Array<Record<string, unknown>> }>;
let fetchCalls: Array<{ url: string; method: string }>;
let commitFailureStatuses: number[];

function pathFromDocName(name: string): string {
  const marker = "/documents/";
  const idx = name.indexOf(marker);
  const raw = idx >= 0 ? name.slice(idx + marker.length) : name;
  return raw.split("/").map((segment) => decodeURIComponent(segment)).join("/");
}

function installFakeFirestore(): void {
  docs = new Map();
  commits = [];
  fetchCalls = [];
  commitFailureStatuses = [];
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    const method = (init.method ?? "GET").toUpperCase();
    fetchCalls.push({ url, method });

    if (url.includes("oauth2.googleapis.com/token")) {
      return new Response(JSON.stringify({ access_token: "fake-access-token", expires_in: 3600 }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    if (url.endsWith(":commit") && method === "POST") {
      const body = JSON.parse(String(init.body ?? "{}")) as {
        writes?: Array<Record<string, unknown>>;
      };
      const writes = body.writes ?? [];
      commits.push({ writes });
      const forced = commitFailureStatuses.shift();
      if (forced) return new Response("forced conflict", { status: forced });

      // Validate all preconditions before applying anything (Firestore commit atomicity).
      for (const write of writes) {
        const update = write.update as { name: string; fields: Record<string, unknown> };
        const docPath = pathFromDocName(update.name);
        const existing = docs.get(docPath);
        const current = write.currentDocument as { exists?: boolean; updateTime?: string } | undefined;
        if (current?.exists === false && existing) {
          return new Response("ALREADY_EXISTS", { status: 409 });
        }
        if (current?.updateTime && existing?.updateTime !== current.updateTime) {
          return new Response("FAILED_PRECONDITION", { status: 409 });
        }
      }
      for (const write of writes) {
        const update = write.update as { name: string; fields: Record<string, unknown> };
        const docPath = pathFromDocName(update.name);
        const mask = write.updateMask as { fieldPaths?: string[] } | undefined;
        const existing = docs.get(docPath);
        let nextFields = update.fields;
        if (mask?.fieldPaths && existing) {
          nextFields = { ...existing.fields };
          for (const field of mask.fieldPaths) {
            if (update.fields[field] === undefined) delete nextFields[field];
            else nextFields[field] = update.fields[field];
          }
        }
        docs.set(docPath, {
          fields: nextFields,
          updateTime: new Date(Date.UTC(2026, 11, 15, 12, 0, commits.length)).toISOString(),
        });
      }
      return new Response("{}", { status: 200, headers: { "Content-Type": "application/json" } });
    }

    if (method === "DELETE") {
      const withoutQuery = url.split("?")[0];
      const marker = "/documents/";
      const idx = withoutQuery.indexOf(marker);
      const docPath =
        idx >= 0
          ? withoutQuery
              .slice(idx + marker.length)
              .split("/")
              .map((segment) => decodeURIComponent(segment))
              .join("/")
          : "";
      if (!docs.has(docPath)) return new Response("NOT_FOUND", { status: 404 });
      docs.delete(docPath);
      return new Response("{}", { status: 200, headers: { "Content-Type": "application/json" } });
    }

    if (method === "GET" || method === "PATCH") {
      const withoutQuery = url.split("?")[0];
      const marker = "/documents/";
      const idx = withoutQuery.indexOf(marker);
      const docPath =
        idx >= 0
          ? withoutQuery
              .slice(idx + marker.length)
              .split("/")
              .map((segment) => decodeURIComponent(segment))
              .join("/")
          : "";
      const existing = docs.get(docPath);
      if (method === "PATCH") {
        if (!existing) return new Response("NOT_FOUND", { status: 404 });
        const body = JSON.parse(String(init.body ?? "{}")) as { fields?: Record<string, unknown> };
        const mask = new URL(url).searchParams.getAll("updateMask.fieldPaths");
        let nextFields = existing.fields;
        if (mask.length > 0) {
          nextFields = { ...existing.fields };
          for (const field of mask) {
            if (body.fields?.[field] === undefined) delete nextFields[field];
            else nextFields[field] = body.fields[field];
          }
        } else {
          nextFields = body.fields ?? {};
        }
        docs.set(docPath, { fields: nextFields, updateTime: new Date(Date.UTC(2026, 11, 15, 13, 0, commits.length)).toISOString() });
        return new Response(JSON.stringify({ name: docPath, fields: nextFields }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (!existing) return new Response("NOT_FOUND", { status: 404 });
      return new Response(JSON.stringify({ name: docPath, fields: existing.fields, updateTime: existing.updateTime }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    return new Response("unsupported", { status: 405 });
  }) as typeof fetch;
}

beforeAll(async () => {
  savedEnv = {};
  for (const key of ENV_KEYS) savedEnv[key] = process.env[key];
  const { privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
  const pem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
  process.env.FIREBASE_PROJECT_ID = "inklab-test-project";
  process.env.FIRESTORE_DATABASE_ID = "(default)";
  process.env.FIREBASE_SERVICE_ACCOUNT_JSON = JSON.stringify({
    client_email: "test-runner@inklab-test-project.iam.gserviceaccount.com",
    private_key: pem,
    token_uri: "https://oauth2.googleapis.com/token",
  });
  delete process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  delete process.env.GOOGLE_APPLICATION_CREDENTIALS;
  originalFetch = globalThis.fetch;
  installFakeFirestore();
  mod = await import("../../server/credits-server.ts");
});

afterAll(() => {
  globalThis.fetch = originalFetch;
  for (const key of ENV_KEYS) {
    if (savedEnv[key] === undefined) delete process.env[key];
    else process.env[key] = savedEnv[key];
  }
});

describe("Firestore REST value encoding", () => {
  it("round-trips strings, numbers, booleans, dates, nulls, arrays, and nested maps", () => {
    const now = new Date("2026-12-15T12:00:00.000Z");
    const encoded = mod.encodeFields({
      s: "hello",
      i: 42,
      f: 1.5,
      b: true,
      nil: null,
      skipped: undefined,
      date: now,
      arr: ["a", 2, { nested: false }],
      map: { x: 1, y: ["z"] },
    });
    expect(Object.keys(encoded)).not.toContain("skipped");
    const decoded = mod.decodeFields(encoded);
    expect(decoded).toEqual({
      s: "hello",
      i: 42,
      f: 1.5,
      b: true,
      nil: null,
      date: now.toISOString(),
      arr: ["a", 2, { nested: false }],
      map: { x: 1, y: ["z"] },
    });
    expect(mod.decodeFields(undefined)).toEqual({});
  });
});

describe("Idempotent server purchase grants", () => {
  it("rejects non-positive millicredit amounts without touching Firestore", async () => {
    installFakeFirestore();
    await expect(
      mod.grantPurchaseCredits({
        userId: "u_invalid",
        provider: "polar",
        eventId: "evt_bad",
        requestedMillicredits: 0,
        amountCents: 100,
      }),
    ).rejects.toThrow("positive millicredit amount");
    await expect(
      mod.grantPurchaseCredits({
        userId: "u_invalid",
        provider: "polar",
        eventId: "evt_bad",
        requestedMillicredits: Number.NaN,
        amountCents: 100,
      }),
    ).rejects.toThrow("positive millicredit amount");
    expect(fetchCalls).toEqual([]);
  });

  it("creates the profile, credits the purchase, writes a SETTLED purchase ledger row, and makes replays no-ops", async () => {
    installFakeFirestore();
    const params = {
      userId: "u_buyer",
      provider: "polar" as const,
      eventId: "evt_paid_123",
      requestedMillicredits: 10_000,
      amountCents: 500,
      profile: { email: "buyer@example.com", displayName: "Buyer" },
    };
    const first = await mod.grantPurchaseCredits(params);
    const expectedLedgerId =
      "purchase_" + crypto.createHash("sha256").update("polar:evt_paid_123").digest("hex").slice(0, 48);
    expect(first).toEqual({
      alreadyProcessed: false,
      creditedMillicredits: 10_000,
      nextBalance: 15_000, // 5,000 signup grant + 10,000 purchase
      ledgerId: expectedLedgerId,
    });

    const userDoc = docs.get("users/u_buyer")!;
    expect(mod.decodeFields(userDoc.fields).creditBalanceMillicredits).toBe(15_000);
    const purchaseDoc = docs.get(`users/u_buyer/credit_ledger/${expectedLedgerId}`)!;
    const ledger = mod.decodeFields(purchaseDoc.fields);
    expect(ledger).toMatchObject({
      userId: "u_buyer",
      kind: "purchase",
      status: "SETTLED",
      estimatedMillicredits: 10_000,
      actualMillicredits: 10_000,
      refundedMillicredits: 0,
      topicId: "polar:500c",
    });

    const purchaseCommit = commits.find((commit) =>
      commit.writes.some((write) => {
        const update = write.update as { name: string };
        return update.name.endsWith(`/credit_ledger/${expectedLedgerId}`);
      }),
    );
    expect(purchaseCommit).toBeTruthy();
    const ledgerWrite = purchaseCommit!.writes.find((write) =>
      (write.update as { name: string }).name.endsWith(`/credit_ledger/${expectedLedgerId}`),
    ) as { currentDocument?: { exists?: boolean } };
    expect(ledgerWrite.currentDocument).toEqual({ exists: false });
    const profileWrite = purchaseCommit!.writes.find((write) =>
      (write.update as { name: string }).name.endsWith("/users/u_buyer"),
    ) as { updateMask?: { fieldPaths?: string[] }; currentDocument?: { updateTime?: string } };
    expect(profileWrite.updateMask?.fieldPaths).toEqual(
      expect.arrayContaining(["creditBalanceMillicredits", "updatedAt"]),
    );
    expect(profileWrite.currentDocument?.updateTime).toBeTruthy();

    const commitsBeforeReplay = commits.length;
    const replay = await mod.grantPurchaseCredits(params);
    expect(replay).toEqual({
      alreadyProcessed: true,
      creditedMillicredits: 10_000,
      nextBalance: 15_000,
      ledgerId: expectedLedgerId,
    });
    expect(commits.length).toBe(commitsBeforeReplay);
    expect(mod.decodeFields(docs.get("users/u_buyer")!.fields).creditBalanceMillicredits).toBe(15_000);
  });

  it("clamps purchases at the maximum balance while recording the actually granted millicredits", async () => {
    installFakeFirestore();
    docs.set("users/u_cap", {
      fields: mod.encodeFields({
        uid: "u_cap",
        email: "cap@example.com",
        displayName: "Cap",
        creditBalanceMillicredits: 95_000,
        createdAt: new Date(),
        updatedAt: new Date(),
      }),
      updateTime: "2026-12-15T00:00:00.000Z",
    });

    const result = await mod.grantPurchaseCredits({
      userId: "u_cap",
      provider: "stripe",
      eventId: "evt_cap_1",
      requestedMillicredits: 20_000,
      amountCents: 1_000,
    });
    expect(result).toMatchObject({
      alreadyProcessed: false,
      creditedMillicredits: 5_000,
      nextBalance: 100_000,
    });
    const ledger = mod.decodeFields(docs.get(`users/u_cap/credit_ledger/${result.ledgerId}`)!.fields);
    expect(ledger).toMatchObject({
      kind: "purchase",
      estimatedMillicredits: 20_000,
      actualMillicredits: 5_000,
      topicId: "stripe:1000c",
    });
    expect(mod.decodeFields(docs.get("users/u_cap")!.fields).creditBalanceMillicredits).toBe(100_000);
  });

  it("derives distinct ledger ids per provider/event and retries on transactional conflicts", async () => {
    installFakeFirestore();
    docs.set("users/u_retry", {
      fields: mod.encodeFields({
        uid: "u_retry",
        email: "retry@example.com",
        displayName: "Retry",
        creditBalanceMillicredits: 100,
        createdAt: new Date(),
        updatedAt: new Date(),
      }),
      updateTime: "2026-12-15T00:00:00.000Z",
    });
    commitFailureStatuses.push(409);
    const polar = await mod.grantPurchaseCredits({
      userId: "u_retry",
      provider: "polar",
      eventId: "same_event_id",
      requestedMillicredits: 400,
      amountCents: 20,
    });
    expect(polar.alreadyProcessed).toBe(false);
    expect(polar.nextBalance).toBe(500);
    const stripe = await mod.grantPurchaseCredits({
      userId: "u_retry",
      provider: "stripe",
      eventId: "same_event_id",
      requestedMillicredits: 400,
      amountCents: 20,
    });
    expect(stripe.alreadyProcessed).toBe(false);
    expect(stripe.nextBalance).toBe(900);
    expect(stripe.ledgerId).not.toBe(polar.ledgerId);
  });

  it("supports server document get/set(merge)/delete helpers", async () => {
    installFakeFirestore();
    expect(await mod.getServerDocument("public_shares/share_1")).toBeNull();
    await mod.setServerDocument("public_shares/share_1", {
      shareId: "share_1",
      published: true,
      revoked: false,
    });
    expect(await mod.getServerDocument("public_shares/share_1")).toEqual({
      shareId: "share_1",
      published: true,
      revoked: false,
    });
    await mod.setServerDocument("public_shares/share_1", { revoked: true }, { merge: true });
    expect(await mod.getServerDocument("public_shares/share_1")).toEqual({
      shareId: "share_1",
      published: true,
      revoked: true,
    });
    await mod.setServerDocument("public_shares/share_new", { shareId: "share_new", published: true });
    await mod.deleteServerDocument("public_shares/share_new");
    expect(await mod.getServerDocument("public_shares/share_new")).toBeNull();
  });
});
