// Frame Theory Finance OS — single financial calculation engine.
// All money is integer PAISE (1 rupee = 100) to avoid floating-point errors.
// Rules ported from Frame_Theory_Complete_Cash_Advance_Profit_Tracker.xlsx (Dashboard formulas).

export type TxType = "Income" | "Expense" | "Transfer";
export type Account = "Business Bank" | "Business Cash" | "Owner Drawings (Hand)";
export type Ledger = "Business" | "Personal" | "Transfer";

export interface Tx {
  id: string;
  date: string; // YYYY-MM-DD
  type: TxType;
  category: string;
  account: Account;
  moneyIn: number;  // paise
  moneyOut: number; // paise
  ledger: Ledger;
  clientId?: string;
  employeeId?: string;
  earnedRevenue?: number;  // paise, recognised when work is delivered
  advanceApplied?: number; // paise, part of an earlier advance now earned
}
export interface SalaryDue { employeeId: string; month: string; due: number; }
export interface Opening { bank: number; cash: number; drawings: number; }
export interface Range { from?: string; to?: string; } // inclusive

const inRange = (t: Tx, r: Range) =>
  (!r.from || t.date >= r.from) && (!r.to || t.date <= r.to);

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

export function summarise(txs: Tx[], opening: Opening, salaries: SalaryDue[], range: Range = {}) {
  const all = txs;
  const bal = (acc: Account, open: number) =>
    open + sum(all.filter(t => t.account === acc).map(t => t.moneyIn - t.moneyOut)); // balances are always cumulative
  const p = txs.filter(t => inRange(t, range));

  const bank = bal("Business Bank", opening.bank);
  const cash = bal("Business Cash", opening.cash);
  const drawingsBalance = bal("Owner Drawings (Hand)", opening.drawings);

  const bizIncome = p.filter(t => t.type === "Income" && t.ledger === "Business");
  const cashReceived = sum(bizIncome.map(t => t.moneyIn));
  const advancesReceived = sum(bizIncome.filter(t => t.category === "Client Advance").map(t => t.moneyIn));
  // Operating expenses exclude Owner Drawings; Transfers never count.
  const opExpenses = sum(p.filter(t => t.type === "Expense" && t.ledger === "Business" && t.category !== "Owner Drawings").map(t => t.moneyOut));
  const salariesPaid = sum(p.filter(t => t.type === "Expense" && t.ledger === "Business" && t.category === "Salary").map(t => t.moneyOut));
  const earnedRevenue = sum(p.map(t => t.earnedRevenue ?? 0));
  const advanceApplied = sum(p.map(t => t.advanceApplied ?? 0));
  const drawingsTaken = sum(p.filter(t => t.type === "Transfer" && t.account === "Owner Drawings (Hand)").map(t => t.moneyIn));
  const personalExpenses = sum(p.filter(t => t.type === "Expense" && t.ledger === "Personal").map(t => t.moneyOut));

  // Unearned advances are cumulative (not range-limited): advances in minus advances applied, ever.
  const unearnedAdvances =
    sum(all.filter(t => t.type === "Income" && t.ledger === "Business" && t.category === "Client Advance").map(t => t.moneyIn)) -
    sum(all.map(t => t.advanceApplied ?? 0));

  // Salaries: dues come from salary records; paid comes ONLY from Salary transactions (never double counted).
  const salaryDue = sum(salaries.map(s => s.due));
  const salaryPaidAll = sum(all.filter(t => t.type === "Expense" && t.category === "Salary").map(t => t.moneyOut));
  const pendingSalaries = Math.max(0, salaryDue - salaryPaidAll);

  return {
    bank, cash, totalBusinessMoney: bank + cash, drawingsBalance,
    cashReceived, advancesReceived, earnedRevenue, advanceApplied, unearnedAdvances,
    opExpenses, salariesPaid, pendingSalaries,
    earnedProfit: earnedRevenue - opExpenses,   // Excel B23
    netBeforeDrawings: cashReceived - opExpenses, // Excel B14 (cash view)
    drawingsTaken, personalExpenses,
  };
}

/** Per-client receivables: contract − collections (advances + later payments). */
export function receivable(contract: number, payments: number[]) {
  const collected = sum(payments);
  return { collected, remaining: Math.max(0, contract - collected), overpaid: Math.max(0, collected - contract) };
}

/** Salary status for one employee-month from salary payments (partial payments supported). */
export function salaryBalance(due: number, payments: number[]) {
  const paid = sum(payments);
  return { paid, balance: due - paid, status: paid === 0 ? "Unpaid" : paid < due ? "Partial" : paid === due ? "Paid" : "Overpaid" };
}

/** Duplicate guard used before saving: same date+type+category+account+amount+description-key. */
export const dupKey = (t: Pick<Tx,"date"|"type"|"category"|"account"|"moneyIn"|"moneyOut"|"employeeId"|"clientId">, ref = "") =>
  [t.date, t.type, t.category, t.account, t.moneyIn, t.moneyOut, t.employeeId ?? "", t.clientId ?? "", ref].join("|");
