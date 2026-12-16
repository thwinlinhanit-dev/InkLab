export const INITIAL_SIGNUP_MILLICREDITS = 5000; // 50.00 credits ($2.50 starter allowance)
export const MILLICREDITS_PER_CREDIT = 100;
/** Transparent pricing: 1 credit = $0.05 (5 cents) = 100 millicredits, so $1 = 2000 millicredits. */
export const CREDIT_PRICE_CENTS = 5;
export const MAX_BALANCE_MILLICREDITS = 100_000;

export type LedgerKind = "grant" | "purchase" | "ai_explain" | "ai_hint" | "stt";
export type LedgerStatus = "PENDING" | "SETTLED" | "REFUNDED";

export class InsufficientCreditsError extends Error {
  readonly statusCode = 402;
  constructor(message = "Insufficient credits. Your balance is 0.") {
    super(message);
    this.name = "InsufficientCreditsError";
  }
}

export function formatCredits(millicredits: number): string {
  return (millicredits / MILLICREDITS_PER_CREDIT).toFixed(2);
}

/**
 * Converts a server-verified purchase amount in cents into millicredits.
 * $0.05 = 1 credit = 100 millicredits, so 1 cent = 20 millicredits.
 */
export function calculatePurchaseMillicredits(amountCents: number): number {
  const cents = Math.max(0, Math.floor(Number.isFinite(amountCents) ? amountCents : 0));
  return cents * (MILLICREDITS_PER_CREDIT / CREDIT_PRICE_CENTS);
}

/**
 * Grants purchased millicredits to a balance, reporting how many millicredits
 * were actually applied (clamped to the same upper bound enforced in rules).
 */
export function applyPurchaseCredits(
  currentBalance: number,
  purchaseMillicredits: number,
): { nextBalance: number; grantedMillicredits: number } {
  const safeCurrent = Math.max(0, Math.floor(currentBalance));
  const safePurchase = Math.max(0, Math.floor(purchaseMillicredits));
  const nextBalance = Math.min(MAX_BALANCE_MILLICREDITS, safeCurrent + safePurchase);
  return { nextBalance, grantedMillicredits: nextBalance - safeCurrent };
}

/**
 * Pure accounting helper: computes actual millicredits from character/token usage.
 * 1 credit (100 millicredits) ~= $0.05.
 */
export function calculateActualMillicredits(params: {
  kind: Exclude<LedgerKind, "grant" | "purchase">;
  inputChars: number;
  outputChars: number;
  ttsChars?: number;
}): number {
  const llmBase = params.kind === "ai_explain" ? 35 : params.kind === "ai_hint" ? 15 : 20;
  const charCost = Math.ceil((params.inputChars + params.outputChars * 2) / 250);
  const ttsCost = Math.ceil((params.ttsChars ?? 0) / 80);
  return Math.max(10, Math.min(400, llmBase + charCost + ttsCost));
}

/**
 * Pure reservation math (atomic balance check + deduction).
 */
export function applyCreditReservation(
  currentBalance: number,
  estimatedMaxCost: number,
): { nextBalance: number; reservedAmount: number } {
  if (currentBalance <= 0) {
    throw new InsufficientCreditsError("402 Payment Required: Credit balance is empty.");
  }
  const reservedAmount = Math.min(currentBalance, Math.max(1, Math.round(estimatedMaxCost)));
  return {
    nextBalance: Math.max(0, currentBalance - reservedAmount),
    reservedAmount,
  };
}

/**
 * Pure settlement math: refunds unused reservation or absorbs overage gracefully by clamping to 0.
 */
export function applyCreditSettlement(
  currentBalanceAfterReserve: number,
  reservedAmount: number,
  actualCost: number,
): {
  nextBalance: number;
  settledCost: number;
  refundedAmount: number;
} {
  const safeActual = Math.max(0, Math.round(actualCost));
  if (safeActual <= reservedAmount) {
    const refundedAmount = reservedAmount - safeActual;
    return {
      nextBalance: currentBalanceAfterReserve + refundedAmount,
      settledCost: safeActual,
      refundedAmount,
    };
  }
  // Actual exceeded reserve: charge remaining balance up to difference, clamping to 0 gracefully
  const extraNeeded = safeActual - reservedAmount;
  const extraCharged = Math.min(currentBalanceAfterReserve, extraNeeded);
  return {
    nextBalance: Math.max(0, currentBalanceAfterReserve - extraCharged),
    settledCost: reservedAmount + extraCharged,
    refundedAmount: 0,
  };
}

export function applyCreditRefund(
  currentBalanceAfterReserve: number,
  reservedAmount: number,
): { nextBalance: number; refundedAmount: number } {
  return {
    nextBalance: currentBalanceAfterReserve + reservedAmount,
    refundedAmount: reservedAmount,
  };
}
