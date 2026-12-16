import { evaluateConditionExpression } from "../condition-expression.ts";

export type EconomicsMode = "supply-demand" | "game-theory";

export interface EconomicsLabState {
  mode: EconomicsMode;
  /** Rightward demand shift in quantity units (can be negative). */
  demandShift: number;
  /** Rightward supply shift in quantity units (can be negative). */
  supplyShift: number;
  rowConfessColConfess: number;
  rowConfessColSilent: number;
  rowSilentColConfess: number;
  rowSilentColSilent: number;
  colConfessColConfess: number;
  colConfessColSilent: number;
  colSilentColConfess: number;
  colSilentColSilent: number;
}

export const DEMAND_BASE_INTERCEPT = 120;
export const DEMAND_SLOPE = 2;
export const SUPPLY_BASE_INTERCEPT = 10;
export const SUPPLY_SLOPE = 3;

export interface SupplyDemandStats {
  demandShift: number;
  supplyShift: number;
  price: number;
  quantity: number;
  demandChokePrice: number;
  supplyFloorPrice: number;
  consumerSurplus: number;
  producerSurplus: number;
  totalSurplus: number;
}

export function computeSupplyDemand(demandShift: number, supplyShift: number): SupplyDemandStats {
  // Demand: Qd = (a + demandShift) - bP ; Supply: Qs = (c + supplyShift) + dP
  const a = DEMAND_BASE_INTERCEPT + demandShift;
  const c = SUPPLY_BASE_INTERCEPT + supplyShift;
  const price = (a - c) / (DEMAND_SLOPE + SUPPLY_SLOPE);
  const quantity = Math.max(0, a - DEMAND_SLOPE * price);
  const demandChokePrice = a / DEMAND_SLOPE;
  const supplyFloorPrice = -c / SUPPLY_SLOPE;
  const consumerSurplus = Math.max(0, 0.5 * quantity * (demandChokePrice - price));
  const producerSurplus = Math.max(0, 0.5 * quantity * (price - supplyFloorPrice));
  return {
    demandShift,
    supplyShift,
    price,
    quantity,
    demandChokePrice,
    supplyFloorPrice,
    consumerSurplus,
    producerSurplus,
    totalSurplus: consumerSurplus + producerSurplus,
  };
}

export interface GameTheoryStats {
  rowActions: [string, string];
  colActions: [string, string];
  rowPayoffs: [[number, number], [number, number]];
  colPayoffs: [[number, number], [number, number]];
  /** Row player's best response for each column j (0 = co-operate/Confess row etc.). */
  rowBestResponse: [number, number];
  colBestResponse: [number, number];
  nashEquilibria: Array<{ row: number; col: number }>;
}

export const ROW_ACTIONS: [string, string] = ["Cooperate", "Defect"];
export const COL_ACTIONS: [string, string] = ["Cooperate", "Defect"];

export function computeGameTheory(
  state: Pick<
    EconomicsLabState,
    | "rowConfessColConfess"
    | "rowConfessColSilent"
    | "rowSilentColConfess"
    | "rowSilentColSilent"
    | "colConfessColConfess"
    | "colConfessColSilent"
    | "colSilentColConfess"
    | "colSilentColSilent"
  >,
): GameTheoryStats {
  // Index 0 = Cooperate/Silent, index 1 = Defect/Confess, so both matrices
  // are indexed [row][col] for the matrix cells shown in the UI.
  const rowPayoffs: [[number, number], [number, number]] = [
    [state.rowSilentColSilent, state.rowSilentColConfess],
    [state.rowConfessColSilent, state.rowConfessColConfess],
  ];
  const colPayoffs: [[number, number], [number, number]] = [
    [state.colSilentColSilent, state.colSilentColConfess],
    [state.colConfessColSilent, state.colConfessColConfess],
  ];

  const rowBestResponse: [number, number] = [
    rowPayoffs[1][0] > rowPayoffs[0][0] ? 1 : 0,
    rowPayoffs[1][1] > rowPayoffs[0][1] ? 1 : 0,
  ];
  const colBestResponse: [number, number] = [
    colPayoffs[0][1] > colPayoffs[0][0] ? 1 : 0,
    colPayoffs[1][1] > colPayoffs[1][0] ? 1 : 0,
  ];

  const nashEquilibria: Array<{ row: number; col: number }> = [];
  for (let r = 0 as 0 | 1; r <= 1; r += 1) {
    for (let c = 0 as 0 | 1; c <= 1; c += 1) {
      if (rowBestResponse[c] === r && colBestResponse[r] === c) {
        nashEquilibria.push({ row: r, col: c });
      }
    }
  }
  return {
    rowActions: ROW_ACTIONS,
    colActions: COL_ACTIONS,
    rowPayoffs,
    colPayoffs,
    rowBestResponse,
    colBestResponse,
    nashEquilibria,
  };
}

export function createInitialEconomicsState(cfg: Record<string, unknown>): EconomicsLabState {
  const num = (key: keyof EconomicsLabState, fallback: number) =>
    typeof cfg[key] === "number" ? (cfg[key] as number) : fallback;
  return {
    mode: cfg.mode === "game-theory" ? "game-theory" : "supply-demand",
    demandShift: num("demandShift", 0),
    supplyShift: num("supplyShift", 0),
    // Classic Prisoner's Dilemma payoffs (T=5, R=3, P=1, S=-2) with Defect
    // strictly dominant for both players: (Cooperate, Cooperate)=3,3;
    // (Cooperate, Defect)=-2,5; (Defect, Cooperate)=5,-2; (Defect, Defect)=1,1.
    rowSilentColSilent: num("rowSilentColSilent", 3),
    rowSilentColConfess: num("rowSilentColConfess", -2),
    rowConfessColSilent: num("rowConfessColSilent", 5),
    rowConfessColConfess: num("rowConfessColConfess", 1),
    colSilentColSilent: num("colSilentColSilent", 3),
    colSilentColConfess: num("colSilentColConfess", 5),
    colConfessColSilent: num("colConfessColSilent", -2),
    colConfessColConfess: num("colConfessColConfess", 1),
  };
}

function evalSingleEconomicsCondition(state: EconomicsLabState, atom: string): boolean {
  const trimmed = atom.trim();
  if (!trimmed) return false;
  const [kind, rawArg = ""] = trimmed.split(":");
  const sd = computeSupplyDemand(state.demandShift, state.supplyShift);
  const gt = computeGameTheory(state);

  if (kind === "mode_is") return state.mode === rawArg;
  if (kind === "demand_shift_gte") return state.demandShift >= Number(rawArg);
  if (kind === "demand_shift_lte") return state.demandShift <= Number(rawArg);
  if (kind === "supply_shift_gte") return state.supplyShift >= Number(rawArg);
  if (kind === "supply_shift_lte") return state.supplyShift <= Number(rawArg);
  if (kind === "price_gte") return sd.price >= Number(rawArg);
  if (kind === "price_lte") return sd.price <= Number(rawArg);
  if (kind === "quantity_gte") return sd.quantity >= Number(rawArg);
  if (kind === "quantity_lte") return sd.quantity <= Number(rawArg);
  if (kind === "consumer_surplus_gte") return sd.consumerSurplus >= Number(rawArg);
  if (kind === "producer_surplus_gte") return sd.producerSurplus >= Number(rawArg);
  if (kind === "total_surplus_gte") return sd.totalSurplus >= Number(rawArg);

  if (kind === "nash_count_gte") return gt.nashEquilibria.length >= Number(rawArg);
  if (kind === "nash_count_is") return gt.nashEquilibria.length === Number(rawArg);
  if (kind === "nash_cell_is") {
    const [r, c] = rawArg.split(",").map(Number);
    return gt.nashEquilibria.some((eq) => eq.row === r && eq.col === c);
  }
  if (kind === "row_best_response_is") {
    const [col, row] = rawArg.split(",").map(Number);
    return gt.rowBestResponse[col === 1 ? 1 : 0] === row;
  }
  if (kind === "col_best_response_is") {
    const [row, col] = rawArg.split(",").map(Number);
    return gt.colBestResponse[row === 1 ? 1 : 0] === col;
  }
  if (kind === "row_defect_strictly_dominant") {
    return (
      gt.rowPayoffs[1][0] > gt.rowPayoffs[0][0] &&
      gt.rowPayoffs[1][1] > gt.rowPayoffs[0][1]
    );
  }
  if (kind === "col_defect_strictly_dominant") {
    return (
      gt.colPayoffs[0][1] > gt.colPayoffs[0][0] &&
      gt.colPayoffs[1][1] > gt.colPayoffs[1][0]
    );
  }
  return false;
}

export function evaluateEconomicsCondition(state: EconomicsLabState, expectedCondition: string): boolean {
  return evaluateConditionExpression(expectedCondition, (atom) =>
    evalSingleEconomicsCondition(state, atom),
  );
}
