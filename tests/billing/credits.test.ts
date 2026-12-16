import { describe, it, expect } from "vitest";
import {
  applyCreditRefund,
  applyCreditReservation,
  applyCreditSettlement,
  applyPurchaseCredits,
  calculateActualMillicredits,
  calculatePurchaseMillicredits,
  InsufficientCreditsError,
  MAX_BALANCE_MILLICREDITS,
} from "../../src/billing/credits.ts";

describe("Atomic Credit Reservation Ledger", () => {
  it("reserves estimated cost and refunds unused millicredits on settlement", () => {
    const startBalance = 1000; // 10.00 credits
    const { nextBalance, reservedAmount } = applyCreditReservation(startBalance, 200);
    expect(reservedAmount).toBe(200);
    expect(nextBalance).toBe(800);

    const settled = applyCreditSettlement(nextBalance, reservedAmount, 85);
    expect(settled.settledCost).toBe(85);
    expect(settled.refundedAmount).toBe(115);
    expect(settled.nextBalance).toBe(915);
  });

  it("rejects reservations with 402 InsufficientCreditsError when balance <= 0", () => {
    expect(() => applyCreditReservation(0, 150)).toThrow(InsufficientCreditsError);
  });

  it("clamps balance to 0 gracefully if final request actualCost exceeds remaining balance", () => {
    const startBalance = 100;
    const { nextBalance, reservedAmount } = applyCreditReservation(startBalance, 150);
    expect(reservedAmount).toBe(100);
    expect(nextBalance).toBe(0);

    const settled = applyCreditSettlement(nextBalance, reservedAmount, 220);
    expect(settled.nextBalance).toBe(0);
    expect(settled.settledCost).toBe(100);
    expect(settled.refundedAmount).toBe(0);
  });

  it("refunds full reservation immediately when AI/TTS fails", () => {
    const { nextBalance, reservedAmount } = applyCreditReservation(500, 180);
    expect(nextBalance).toBe(320);

    const refunded = applyCreditRefund(nextBalance, reservedAmount);
    expect(refunded.refundedAmount).toBe(180);
    expect(refunded.nextBalance).toBe(500);
  });

  it("computes deterministic millicredit usage", () => {
    const cost = calculateActualMillicredits({
      kind: "ai_explain",
      inputChars: 500,
      outputChars: 600,
      ttsChars: 240,
    });
    expect(cost).toBeGreaterThan(35);
    expect(cost).toBeLessThanOrEqual(400);
  });
});

describe("Purchase Credit Math ($0.05 per credit)", () => {
  it("converts verified cents to millicredits at 20 millicredits per cent", () => {
    expect(calculatePurchaseMillicredits(500)).toBe(10_000);
    expect(calculatePurchaseMillicredits(1)).toBe(20);
    expect(calculatePurchaseMillicredits(10.9)).toBe(200);
    expect(calculatePurchaseMillicredits(0)).toBe(0);
    expect(calculatePurchaseMillicredits(-250)).toBe(0);
    expect(calculatePurchaseMillicredits(Number.NaN)).toBe(0);
  });

  it("grants purchased credits and clamps at the server/rules balance cap", () => {
    expect(applyPurchaseCredits(5_000, 10_000)).toEqual({
      nextBalance: 15_000,
      grantedMillicredits: 10_000,
    });
    expect(applyPurchaseCredits(95_000, 20_000)).toEqual({
      nextBalance: MAX_BALANCE_MILLICREDITS,
      grantedMillicredits: 5_000,
    });
    expect(applyPurchaseCredits(MAX_BALANCE_MILLICREDITS, 20_000)).toEqual({
      nextBalance: MAX_BALANCE_MILLICREDITS,
      grantedMillicredits: 0,
    });
    expect(applyPurchaseCredits(100, -50)).toEqual({
      nextBalance: 100,
      grantedMillicredits: 0,
    });
  });
});
