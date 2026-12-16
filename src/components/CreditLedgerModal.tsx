import { X } from "lucide-react";
import type { User } from "firebase/auth";
import { formatCredits, type CreditLedgerRecord } from "../billing/credits.ts";

interface CreditLedgerModalProps {
  open: boolean;
  onClose: () => void;
  user: User | null;
  balanceMillicredits: number;
  ledger: CreditLedgerRecord[];
  onSignOut: () => void;
}

export function CreditLedgerModal({
  open,
  onClose,
  user,
  balanceMillicredits,
  ledger,
  onSignOut,
}: CreditLedgerModalProps) {
  if (!open || !user) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/40 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Account and Credit Ledger"
    >
      <div className="bg-white border border-slate-200 rounded-2xl max-w-xl w-full shadow-lg overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Account &amp; Credit Ledger
            </h2>
            <p className="text-xs text-slate-500">
              {user.displayName || "Learner"} · {user.email}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100"
            aria-label="Close ledger dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-xl px-4 py-3">
            <div>
              <div className="text-xs text-slate-500">Available AI Tutor Balance</div>
              <div className="font-display text-2xl font-bold text-slate-900 tabular-nums">
                {formatCredits(balanceMillicredits)} credits
              </div>
              <div className="text-xs text-slate-500 mt-0.5">
                Local Python &amp; Math labs always run at $0 cost.
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onSignOut();
                onClose();
              }}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 whitespace-nowrap"
            >
              Sign out
            </button>
          </div>

          <div>
            <h3 className="text-xs font-semibold text-slate-700 mb-2.5">
              Recent Credit Reservations &amp; Settlements
            </h3>
            {ledger.length === 0 ? (
              <div className="text-xs text-slate-500 py-6 text-center border border-slate-100 rounded-lg">
                No AI Tutor usage recorded yet.
              </div>
            ) : (
              <div className="border border-slate-200 rounded-xl overflow-hidden max-h-64 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-2 px-3 font-medium">Action</th>
                      <th className="py-2 px-3 font-medium">Topic</th>
                      <th className="py-2 px-3 font-medium">Status</th>
                      <th className="py-2 px-3 font-medium text-right">Charged</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {ledger.map((row) => (
                      <tr key={row.id} className="text-slate-700">
                        <td className="py-2 px-3 font-medium">
                          {row.kind === "grant"
                            ? "Starter Grant"
                            : row.kind === "ai_explain"
                              ? "Explain & Sketch"
                              : row.kind === "ai_hint"
                                ? "Socratic Hint"
                                : "Voice Transcribe"}
                        </td>
                        <td className="py-2 px-3 text-slate-500 truncate max-w-[140px]">
                          {row.topicId}
                        </td>
                        <td className="py-2 px-3 font-mono text-[11px]">
                          {row.status}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums">
                          {row.kind === "grant"
                            ? `+${formatCredits(row.estimatedMillicredits)}`
                            : row.status === "REFUNDED"
                              ? "0.00 (refunded)"
                              : `-${formatCredits(row.actualMillicredits)}`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
