import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  INITIAL_SIGNUP_MILLICREDITS,
  applyCreditRefund,
  applyCreditReservation,
  applyCreditSettlement,
  applyPurchaseCredits,
  type LedgerKind,
} from "../src/billing/credit-math.ts";

/**
 * Server-only Firestore credit accounting over the Firestore REST API.
 *
 * Uses a service account (FIREBASE_SERVICE_ACCOUNT_JSON or
 * GOOGLE_APPLICATION_CREDENTIALS) or the Cloud Run metadata server to obtain
 * an OAuth access token. Admin writes bypass client security rules, which deny
 * client writes to creditBalanceMillicredits and credit_ledger entirely.
 */

interface FirebaseAppletConfig {
  projectId?: string;
  firestoreDatabaseId?: string;
}

interface ServiceAccount {
  client_email: string;
  private_key: string;
  token_uri?: string;
}

interface FirestoreDoc {
  fields: Record<string, unknown>;
  updateTime: string;
}

interface FirestoreWrite {
  update: { name: string; fields: Record<string, unknown> };
  updateMask?: { fieldPaths: string[] };
  currentDocument?: { updateTime?: string; exists?: boolean };
}

class DocumentConflictError extends Error {
  constructor() {
    super("Firestore transaction conflict");
    this.name = "DocumentConflictError";
  }
}

const MAX_TRANSACTION_RETRIES = 4;

function loadAppletConfig(): FirebaseAppletConfig {
  try {
    const configPath = path.resolve(process.cwd(), "firebase-applet-config.json");
    return JSON.parse(fs.readFileSync(configPath, "utf-8")) as FirebaseAppletConfig;
  } catch {
    return {};
  }
}

const appletConfig = loadAppletConfig();
const projectId = process.env.FIREBASE_PROJECT_ID || appletConfig.projectId || "";
const databaseId =
  process.env.FIRESTORE_DATABASE_ID || appletConfig.firestoreDatabaseId || "(default)";

function firestoreBaseUrl(): string {
  if (!projectId) {
    throw new Error("Firebase project ID is not configured for server credits.");
  }
  return `https://firestore.googleapis.com/v1/projects/${projectId}/databases/${encodeURIComponent(databaseId)}/documents`;
}

function encodeDocPath(docPath: string): string {
  return docPath
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
}

function docName(docPath: string): string {
  return `${firestoreBaseUrl()}/${encodeDocPath(docPath)}`;
}

let serviceAccountLoaded = false;
let serviceAccount: ServiceAccount | null = null;

function readServiceAccount(): ServiceAccount | null {
  if (serviceAccountLoaded) return serviceAccount;
  serviceAccountLoaded = true;

  const inlineJson =
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON || process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (inlineJson) {
    try {
      serviceAccount = JSON.parse(inlineJson) as ServiceAccount;
      return serviceAccount;
    } catch {
      serviceAccount = null;
    }
  }

  const credentialsPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
  if (credentialsPath) {
    try {
      const resolved = path.resolve(credentialsPath);
      serviceAccount = JSON.parse(fs.readFileSync(resolved, "utf-8")) as ServiceAccount;
      return serviceAccount;
    } catch {
      serviceAccount = null;
    }
  }

  return serviceAccount;
}

let cachedAccessToken: { token: string; expiresAt: number } | null = null;

async function getAccessToken(): Promise<string> {
  if (cachedAccessToken && cachedAccessToken.expiresAt > Date.now() + 60_000) {
    return cachedAccessToken.token;
  }

  const account = readServiceAccount();
  if (account?.client_email && account.private_key) {
    const now = Math.floor(Date.now() / 1000);
    const tokenUri = account.token_uri || "https://oauth2.googleapis.com/token";
    const header = Buffer.from(JSON.stringify({ alg: "RS256", typ: "JWT" })).toString(
      "base64url",
    );
    const claim = Buffer.from(
      JSON.stringify({
        iss: account.client_email,
        scope: "https://www.googleapis.com/auth/datastore",
        aud: tokenUri,
        iat: now,
        exp: now + 3600,
      }),
    ).toString("base64url");
    const unsigned = `${header}.${claim}`;
    const signature = crypto
      .sign("RSA-SHA256", Buffer.from(unsigned), account.private_key)
      .toString("base64url");
    const assertion = `${unsigned}.${signature}`;

    const tokenRes = await fetch(tokenUri, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion,
      }),
    });
    if (!tokenRes.ok) {
      throw new Error(`Failed to obtain Google access token (${tokenRes.status}).`);
    }
    const tokenJson = (await tokenRes.json()) as {
      access_token?: string;
      expires_in?: number;
    };
    if (!tokenJson.access_token) {
      throw new Error("Google token response did not include an access token.");
    }
    cachedAccessToken = {
      token: tokenJson.access_token,
      expiresAt: Date.now() + (tokenJson.expires_in ?? 3600) * 1000,
    };
    return cachedAccessToken.token;
  }

  // Cloud Run / GCE application default credentials via metadata server.
  try {
    const metadataRes = await fetch(
      "http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token",
      {
        headers: { "Metadata-Flavor": "Google" },
        signal: AbortSignal.timeout(1500),
      },
    );
    if (metadataRes.ok) {
      const metadataJson = (await metadataRes.json()) as {
        access_token?: string;
        expires_in?: number;
      };
      if (metadataJson.access_token) {
        cachedAccessToken = {
          token: metadataJson.access_token,
          expiresAt: Date.now() + (metadataJson.expires_in ?? 3600) * 1000,
        };
        return cachedAccessToken.token;
      }
    }
  } catch {
    // Fall through to configuration error below.
  }

  throw new Error(
    "Server Firestore credentials are not configured. Set FIREBASE_SERVICE_ACCOUNT_JSON or GOOGLE_APPLICATION_CREDENTIALS.",
  );
}

function decodeString(fields: Record<string, unknown> | undefined, key: string): string {
  const raw = fields?.[key] as { stringValue?: string } | undefined;
  return typeof raw?.stringValue === "string" ? raw.stringValue : "";
}

function decodeInt(fields: Record<string, unknown> | undefined, key: string): number {
  const raw = fields?.[key] as { integerValue?: string | number; doubleValue?: number } | undefined;
  if (raw?.integerValue !== undefined) return Number(raw.integerValue);
  if (raw?.doubleValue !== undefined) return Number(raw.doubleValue);
  return 0;
}

function encodeValue(value: unknown): unknown {
  if (value === null || value === undefined) return { nullValue: null };
  if (value instanceof Date) return { timestampValue: value.toISOString() };
  if (typeof value === "boolean") return { booleanValue: value };
  if (typeof value === "number") {
    if (Number.isInteger(value) && Math.abs(value) <= Number.MAX_SAFE_INTEGER) {
      return { integerValue: String(value) };
    }
    if (!Number.isFinite(value)) return { nullValue: null };
    return { doubleValue: value };
  }
  if (typeof value === "string") return { stringValue: value };
  if (Array.isArray(value)) {
    return { arrayValue: { values: value.map((item) => encodeValue(item)) } };
  }
  if (typeof value === "object") {
    const nested: Record<string, unknown> = {};
    for (const [key, nestedValue] of Object.entries(value as Record<string, unknown>)) {
      if (nestedValue !== undefined) nested[key] = encodeValue(nestedValue);
    }
    return { mapValue: { fields: nested } };
  }
  return { stringValue: String(value) };
}

export function encodeFields(values: Record<string, unknown>): Record<string, unknown> {
  const encoded: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined) continue;
    encoded[key] = encodeValue(value);
  }
  return encoded;
}

function decodeValue(raw: unknown): unknown {
  if (!raw || typeof raw !== "object") return undefined;
  const rec = raw as Record<string, unknown>;
  if ("stringValue" in rec) return rec.stringValue;
  if ("integerValue" in rec) return Number(rec.integerValue);
  if ("doubleValue" in rec) return Number(rec.doubleValue);
  if ("booleanValue" in rec) return Boolean(rec.booleanValue);
  if ("nullValue" in rec) return null;
  if ("timestampValue" in rec) return rec.timestampValue;
  if ("arrayValue" in rec) {
    const arr = rec.arrayValue as { values?: unknown[] } | undefined;
    return (arr?.values ?? []).map((item) => decodeValue(item));
  }
  if ("mapValue" in rec) {
    const map = rec.mapValue as { fields?: Record<string, unknown> } | undefined;
    return decodeFields(map?.fields ?? {});
  }
  return undefined;
}

/** Decodes a Firestore REST `fields` map into plain JSON-compatible values. */
export function decodeFields(fields: Record<string, unknown> | undefined): Record<string, unknown> {
  const decoded: Record<string, unknown> = {};
  if (!fields) return decoded;
  for (const [key, raw] of Object.entries(fields)) {
    decoded[key] = decodeValue(raw);
  }
  return decoded;
}

async function firestoreRequest(
  url: string,
  init: RequestInit = {},
): Promise<Response> {
  const token = await getAccessToken();
  return fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });
}

async function fetchDocument(docPath: string): Promise<FirestoreDoc | null> {
  const res = await firestoreRequest(docName(docPath));
  if (res.status === 404) return null;
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`Firestore read failed (${res.status}): ${detail.slice(0, 300)}`);
  }
  const data = (await res.json()) as {
    fields?: Record<string, unknown>;
    updateTime?: string;
  };
  return {
    fields: data.fields ?? {},
    updateTime: data.updateTime ?? "",
  };
}

async function commitWrites(writes: FirestoreWrite[]): Promise<void> {
  const res = await firestoreRequest(`${firestoreBaseUrl()}:commit`, {
    method: "POST",
    body: JSON.stringify({ writes }),
  });
  if (res.status === 409) throw new DocumentConflictError();
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    if (detail.includes("ABORTED") || detail.includes("FAILED_PRECONDITION")) {
      throw new DocumentConflictError();
    }
    throw new Error(`Firestore commit failed (${res.status}): ${detail.slice(0, 300)}`);
  }
}

function buildLedgerFields(params: {
  userId: string;
  kind: LedgerKind;
  status: "PENDING" | "SETTLED" | "REFUNDED";
  estimatedMillicredits: number;
  actualMillicredits: number;
  refundedMillicredits: number;
  topicId: string;
  createdAt: Date;
  updatedAt: Date;
}): Record<string, unknown> {
  return {
    userId: params.userId,
    kind: params.kind,
    status: params.status,
    estimatedMillicredits: params.estimatedMillicredits,
    actualMillicredits: params.actualMillicredits,
    refundedMillicredits: params.refundedMillicredits,
    topicId: params.topicId.slice(0, 100),
    createdAt: params.createdAt,
    updatedAt: params.updatedAt,
  };
}

function makeWrite(
  docPath: string,
  fields: Record<string, unknown>,
  options: { updateTime?: string; exists?: boolean; updateMask?: string[] } = {},
): FirestoreWrite {
  const write: FirestoreWrite = {
    update: { name: docName(docPath), fields: encodeFields(fields) },
  };
  if (options.updateMask) {
    write.updateMask = { fieldPaths: options.updateMask };
  }
  if (options.updateTime) {
    write.currentDocument = { updateTime: options.updateTime };
  } else if (options.exists === false) {
    write.currentDocument = { exists: false };
  }
  return write;
}

export interface ServerUserProfileHint {
  email?: string;
  displayName?: string;
}

async function withRetry<T>(fn: () => Promise<T>): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < MAX_TRANSACTION_RETRIES; attempt += 1) {
    try {
      return await fn();
    } catch (error) {
      if (!(error instanceof DocumentConflictError)) throw error;
      lastError = error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Firestore transaction conflict");
}

export async function ensureServerUserProfile(
  userId: string,
  profile: ServerUserProfileHint = {},
): Promise<number> {
  return withRetry(async () => {
    const userPath = `users/${userId}`;
    const userDoc = await fetchDocument(userPath);
    if (userDoc) {
      return decodeInt(userDoc.fields, "creditBalanceMillicredits");
    }

    const now = new Date();
    const displayName = (profile.displayName || profile.email?.split("@")[0] || "Learner").slice(
      0,
      120,
    );
    const email = (profile.email || "learner@inklab.app").slice(0, 200);
    const grantLedgerId = crypto.randomUUID();
    const grantPath = `users/${userId}/credit_ledger/${grantLedgerId}`;

    const writes: FirestoreWrite[] = [
      makeWrite(
        userPath,
        {
          uid: userId,
          email,
          displayName,
          creditBalanceMillicredits: INITIAL_SIGNUP_MILLICREDITS,
          createdAt: now,
          updatedAt: now,
        },
        { exists: false },
      ),
      makeWrite(
        grantPath,
        buildLedgerFields({
          userId,
          kind: "grant",
          status: "SETTLED",
          estimatedMillicredits: INITIAL_SIGNUP_MILLICREDITS,
          actualMillicredits: 0,
          refundedMillicredits: 0,
          topicId: "welcome-grant",
          createdAt: now,
          updatedAt: now,
        }),
      ),
    ];
    await commitWrites(writes);
    return INITIAL_SIGNUP_MILLICREDITS;
  });
}

export async function reserveServerCredits(params: {
  userId: string;
  kind: Exclude<LedgerKind, "grant" | "purchase">;
  topicId: string;
  estimatedMaxCost: number;
  profile?: ServerUserProfileHint;
}): Promise<{ ledgerId: string; reservedAmount: number; balanceAfterReserve: number }> {
  let ensuredProfile = false;

  return withRetry(async () => {
    const userPath = `users/${params.userId}`;
    let userDoc = await fetchDocument(userPath);
    if (!userDoc) {
      if (!ensuredProfile) {
        ensuredProfile = true;
        await ensureServerUserProfile(params.userId, params.profile);
        userDoc = await fetchDocument(userPath);
      }
      if (!userDoc) {
        throw new Error("Unable to initialize learner credit profile.");
      }
    }

    const currentBalance = decodeInt(userDoc.fields, "creditBalanceMillicredits");
    const { nextBalance, reservedAmount } = applyCreditReservation(
      currentBalance,
      params.estimatedMaxCost,
    );
    const ledgerId = crypto.randomUUID();
    const now = new Date();
    const ledgerPath = `users/${params.userId}/credit_ledger/${ledgerId}`;

    await commitWrites([
      makeWrite(
        userPath,
        {
          creditBalanceMillicredits: nextBalance,
          updatedAt: now,
        },
        {
          updateTime: userDoc.updateTime,
          updateMask: ["creditBalanceMillicredits", "updatedAt"],
        },
      ),
      makeWrite(
        ledgerPath,
        buildLedgerFields({
          userId: params.userId,
          kind: params.kind,
          status: "PENDING",
          estimatedMillicredits: reservedAmount,
          actualMillicredits: 0,
          refundedMillicredits: 0,
          topicId: params.topicId,
          createdAt: now,
          updatedAt: now,
        }),
        { exists: false },
      ),
    ]);

    return {
      ledgerId,
      reservedAmount,
      balanceAfterReserve: nextBalance,
    };
  });
}

export async function settleServerCredits(
  userId: string,
  ledgerId: string,
  actualCost: number,
): Promise<{ nextBalance: number; settledCost: number; refundedAmount: number }> {
  return withRetry(async () => {
    const userPath = `users/${userId}`;
    const ledgerPath = `users/${userId}/credit_ledger/${ledgerId}`;
    const [userDoc, ledgerDoc] = await Promise.all([
      fetchDocument(userPath),
      fetchDocument(ledgerPath),
    ]);
    if (!userDoc || !ledgerDoc) {
      throw new Error("Reservation record not found.");
    }
    const ledgerStatus = decodeString(ledgerDoc.fields, "status");
    if (ledgerStatus !== "PENDING") {
      return {
        nextBalance: decodeInt(userDoc.fields, "creditBalanceMillicredits"),
        settledCost: decodeInt(ledgerDoc.fields, "actualMillicredits"),
        refundedAmount: decodeInt(ledgerDoc.fields, "refundedMillicredits"),
      };
    }

    const currentBalance = decodeInt(userDoc.fields, "creditBalanceMillicredits");
    const reserved = decodeInt(ledgerDoc.fields, "estimatedMillicredits");
    const result = applyCreditSettlement(currentBalance, reserved, actualCost);
    const now = new Date();

    await commitWrites([
      makeWrite(
        userPath,
        {
          creditBalanceMillicredits: result.nextBalance,
          updatedAt: now,
        },
        {
          updateTime: userDoc.updateTime,
          updateMask: ["creditBalanceMillicredits", "updatedAt"],
        },
      ),
      makeWrite(
        ledgerPath,
        {
          status: "SETTLED",
          actualMillicredits: result.settledCost,
          refundedMillicredits: result.refundedAmount,
          updatedAt: now,
        },
        {
          updateTime: ledgerDoc.updateTime,
          updateMask: [
            "status",
            "actualMillicredits",
            "refundedMillicredits",
            "updatedAt",
          ],
        },
      ),
    ]);

    return result;
  });
}

export async function refundServerCredits(
  userId: string,
  ledgerId: string,
): Promise<number> {
  return withRetry(async () => {
    const userPath = `users/${userId}`;
    const ledgerPath = `users/${userId}/credit_ledger/${ledgerId}`;
    const [userDoc, ledgerDoc] = await Promise.all([
      fetchDocument(userPath),
      fetchDocument(ledgerPath),
    ]);
    if (!userDoc || !ledgerDoc) {
      return 0;
    }
    const ledgerStatus = decodeString(ledgerDoc.fields, "status");
    if (ledgerStatus !== "PENDING") {
      return decodeInt(userDoc.fields, "creditBalanceMillicredits");
    }

    const currentBalance = decodeInt(userDoc.fields, "creditBalanceMillicredits");
    const reserved = decodeInt(ledgerDoc.fields, "estimatedMillicredits");
    const { nextBalance, refundedAmount } = applyCreditRefund(currentBalance, reserved);
    const now = new Date();

    await commitWrites([
      makeWrite(
        userPath,
        {
          creditBalanceMillicredits: nextBalance,
          updatedAt: now,
        },
        {
          updateTime: userDoc.updateTime,
          updateMask: ["creditBalanceMillicredits", "updatedAt"],
        },
      ),
      makeWrite(
        ledgerPath,
        {
          status: "REFUNDED",
          actualMillicredits: 0,
          refundedMillicredits: refundedAmount,
          updatedAt: now,
        },
        {
          updateTime: ledgerDoc.updateTime,
          updateMask: [
            "status",
            "actualMillicredits",
            "refundedMillicredits",
            "updatedAt",
          ],
        },
      ),
    ]);

    return nextBalance;
  });
}

/**
 * Server-only generic Firestore document helpers. Used for explanation cache
 * entries and public share projections; browsers never call these directly.
 */
export async function getServerDocument(docPath: string): Promise<Record<string, unknown> | null> {
  const doc = await fetchDocument(docPath);
  if (!doc) return null;
  return decodeFields(doc.fields);
}

/**
 * Server-only bounded document write. With `merge`, only the supplied fields
 * are touched (PATCH + updateMask); otherwise the document is replaced.
 */
export async function setServerDocument(
  docPath: string,
  values: Record<string, unknown>,
  options: { merge?: boolean } = {},
): Promise<void> {
  if (!options.merge) {
    await commitWrites([makeWrite(docPath, values)]);
    return;
  }
  const params = new URLSearchParams();
  for (const key of Object.keys(values)) {
    params.append("updateMask.fieldPaths", key);
  }
  const res = await firestoreRequest(`${docName(docPath)}?${params.toString()}`, {
    method: "PATCH",
    body: JSON.stringify({ fields: encodeFields(values) }),
  });
  if (res.status === 404) {
    await commitWrites([makeWrite(docPath, values)]);
    return;
  }
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`Firestore document update failed (${res.status}): ${detail.slice(0, 300)}`);
  }
}

export async function deleteServerDocument(docPath: string): Promise<void> {
  const res = await firestoreRequest(docName(docPath), { method: "DELETE" });
  if (!res.ok && res.status !== 404) {
    const detail = await res.text().catch(() => "");
    throw new Error(`Firestore document delete failed (${res.status}): ${detail.slice(0, 300)}`);
  }
}

export interface PurchaseGrantResult {
  alreadyProcessed: boolean;
  creditedMillicredits: number;
  nextBalance: number;
  ledgerId: string;
}

/**
 * Idempotently grants verified purchase millicredits. The ledger row id is
 * derived from `${provider}:${eventId}` and created with `exists: false`, so a
 * replayed webhook can never double-grant even across concurrent deliveries.
 */
export async function grantPurchaseCredits(params: {
  userId: string;
  provider: "polar" | "stripe";
  eventId: string;
  requestedMillicredits: number;
  amountCents: number;
  profile?: ServerUserProfileHint;
}): Promise<PurchaseGrantResult> {
  const requested = Math.floor(params.requestedMillicredits);
  if (!Number.isFinite(requested) || requested <= 0) {
    throw new Error("Purchase grant requires a positive millicredit amount.");
  }
  const ledgerId =
    "purchase_" +
    crypto
      .createHash("sha256")
      .update(`${params.provider}:${params.eventId}`)
      .digest("hex")
      .slice(0, 48);
  let ensuredProfile = false;

  return withRetry(async () => {
    const userPath = `users/${params.userId}`;
    let userDoc = await fetchDocument(userPath);
    if (!userDoc) {
      if (!ensuredProfile) {
        ensuredProfile = true;
        await ensureServerUserProfile(params.userId, params.profile);
        userDoc = await fetchDocument(userPath);
      }
      if (!userDoc) throw new Error("Unable to initialize learner credit profile.");
    }

    const ledgerPath = `users/${params.userId}/credit_ledger/${ledgerId}`;
    const existingLedger = await fetchDocument(ledgerPath);
    const currentBalance = decodeInt(userDoc.fields, "creditBalanceMillicredits");
    if (existingLedger) {
      return {
        alreadyProcessed: true,
        creditedMillicredits: decodeInt(existingLedger.fields, "actualMillicredits"),
        nextBalance: currentBalance,
        ledgerId,
      };
    }

    const { nextBalance, grantedMillicredits } = applyPurchaseCredits(currentBalance, requested);
    const now = new Date();
    await commitWrites([
      makeWrite(
        userPath,
        { creditBalanceMillicredits: nextBalance, updatedAt: now },
        {
          updateTime: userDoc.updateTime,
          updateMask: ["creditBalanceMillicredits", "updatedAt"],
        },
      ),
      makeWrite(
        ledgerPath,
        buildLedgerFields({
          userId: params.userId,
          kind: "purchase",
          status: "SETTLED",
          estimatedMillicredits: requested,
          actualMillicredits: grantedMillicredits,
          refundedMillicredits: 0,
          topicId: `${params.provider}:${Math.max(0, Math.floor(params.amountCents))}c`,
          createdAt: now,
          updatedAt: now,
        }),
        { exists: false },
      ),
    ]);

    return {
      alreadyProcessed: false,
      creditedMillicredits: grantedMillicredits,
      nextBalance,
      ledgerId,
    };
  });
}
