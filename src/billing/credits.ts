import {
  collection,
  getDocs,
  limit,
  query,
  where,
  type Timestamp,
} from "firebase/firestore";
import type { User } from "firebase/auth";
import { db, handleFirestoreError, OperationType } from "../lib/firebase.ts";
import type { LedgerKind, LedgerStatus } from "./credit-math.ts";

export * from "./credit-math.ts";

export interface CreditLedgerRecord {
  id: string;
  userId: string;
  kind: LedgerKind;
  status: LedgerStatus;
  estimatedMillicredits: number;
  actualMillicredits: number;
  refundedMillicredits: number;
  topicId: string;
  createdAt?: Timestamp | Date;
}

async function authHeadersFor(user: User): Promise<Record<string, string>> {
  const idToken = await user.getIdToken();
  return { Authorization: `Bearer ${idToken}` };
}

/**
 * Ensures the signed-in learner's server-owned profile and starter grant exist.
 * Balance and credit ledger mutations happen exclusively on the server.
 */
export async function ensureUserProfile(user: User): Promise<number> {
  const res = await fetch("/api/account/sync", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(await authHeadersFor(user)),
    },
  });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(payload.error || "Unable to sync account balance.");
  }
  return Number(payload.balanceMillicredits ?? 0);
}

export async function listCreditLedger(userId: string): Promise<CreditLedgerRecord[]> {
  const path = `users/${userId}/credit_ledger`;
  try {
    const q = query(
      collection(db, "users", userId, "credit_ledger"),
      where("userId", "==", userId),
      limit(30),
    );
    const snap = await getDocs(q);
    const rows = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        userId: String(data.userId),
        kind: data.kind as LedgerKind,
        status: data.status as LedgerStatus,
        estimatedMillicredits: Number(data.estimatedMillicredits ?? 0),
        actualMillicredits: Number(data.actualMillicredits ?? 0),
        refundedMillicredits: Number(data.refundedMillicredits ?? 0),
        topicId: String(data.topicId ?? ""),
        createdAt: data.createdAt,
      };
    });
    rows.sort((a, b) => {
      const aMs = a.createdAt && "toMillis" in a.createdAt ? a.createdAt.toMillis() : 0;
      const bMs = b.createdAt && "toMillis" in b.createdAt ? b.createdAt.toMillis() : 0;
      return bMs - aMs;
    });
    return rows.slice(0, 20);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
