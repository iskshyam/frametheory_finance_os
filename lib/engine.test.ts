import test from "node:test";
import assert from "node:assert/strict";
import { summarise, receivable, salaryBalance } from "./engine.ts";
import type { Tx } from "./engine.ts";
const R = (n: number) => n * 100;
let n = 0;
const tx = (o: Partial<Tx>): Tx => ({ id: String(++n), date: "2026-12-10", type: "Income", category: "", account: "Business Bank", moneyIn: 0, moneyOut: 0, ledger: "Business", ...o });
const open = { bank: 0, cash: 0, drawings: 0 };

test("advance ₹20,000 is cash but NOT earned revenue", () => {
  const s = summarise([tx({ category: "Client Advance", moneyIn: R(20000) })], open, []);
  assert.equal(s.bank, R(20000)); assert.equal(s.cashReceived, R(20000));
  assert.equal(s.earnedRevenue, 0); assert.equal(s.unearnedAdvances, R(20000));
});
test("second payment ₹10,000 + revenue earned ₹30,000 using the advance: no double count", () => {
  const s = summarise([
    tx({ category: "Client Advance", moneyIn: R(20000) }),
    tx({ category: "Client Final Payment", moneyIn: R(10000), earnedRevenue: R(30000), advanceApplied: R(20000) }),
  ], open, []);
  assert.equal(s.cashReceived, R(30000)); assert.equal(s.earnedRevenue, R(30000));
  assert.equal(s.unearnedAdvances, 0); assert.equal(s.bank, R(30000));
});
test("receivable and partial payments", () => {
  assert.deepEqual(receivable(R(30000), [R(20000), R(10000)]), { collected: R(30000), remaining: 0, overpaid: 0 });
  assert.equal(receivable(R(30000), [R(20000)]).remaining, R(10000));
});
test("bank→cash transfer does not inflate income, expenses or profit", () => {
  const s = summarise([
    tx({ category: "Client Final Payment", moneyIn: R(50000), earnedRevenue: R(50000) }),
    tx({ type: "Transfer", ledger: "Transfer", category: "Transfer", account: "Business Bank", moneyOut: R(5000) }),
    tx({ type: "Transfer", ledger: "Transfer", category: "Transfer", account: "Business Cash", moneyIn: R(5000) }),
  ], open, []);
  assert.equal(s.cashReceived, R(50000)); assert.equal(s.opExpenses, 0);
  assert.equal(s.totalBusinessMoney, R(50000)); assert.equal(s.bank, R(45000)); assert.equal(s.cash, R(5000));
});
test("owner drawings reduce business money but not operating profit", () => {
  const s = summarise([
    tx({ category: "Client Final Payment", moneyIn: R(50000), earnedRevenue: R(50000) }),
    tx({ type: "Transfer", ledger: "Transfer", category: "Transfer", account: "Business Bank", moneyOut: R(10000) }),
    tx({ type: "Transfer", ledger: "Transfer", category: "Transfer", account: "Owner Drawings (Hand)", moneyIn: R(10000) }),
    tx({ type: "Expense", ledger: "Personal", category: "Home Support", account: "Owner Drawings (Hand)", moneyOut: R(2000) }),
  ], open, []);
  assert.equal(s.earnedProfit, R(50000)); assert.equal(s.opExpenses, 0);
  assert.equal(s.drawingsTaken, R(10000)); assert.equal(s.personalExpenses, R(2000));
  assert.equal(s.drawingsBalance, R(8000)); assert.equal(s.totalBusinessMoney, R(40000));
});
test("salary: counted once as expense, partial payments tracked, pending correct", () => {
  const txs = [tx({ type: "Expense", category: "Salary", moneyOut: R(10000), employeeId: "e1" }),
               tx({ type: "Expense", category: "Salary", moneyOut: R(5000), employeeId: "e1" })];
  const s = summarise(txs, { bank: R(100000), cash: 0, drawings: 0 }, [{ employeeId: "e1", month: "2026-12", due: R(20000) }]);
  assert.equal(s.salariesPaid, R(15000)); assert.equal(s.opExpenses, R(15000)); // once, not twice
  assert.equal(s.pendingSalaries, R(5000)); assert.equal(s.bank, R(85000));
  assert.equal(salaryBalance(R(20000), [R(10000), R(5000)]).status, "Partial");
});
test("date range filters flows but balances stay cumulative", () => {
  const s = summarise([
    tx({ date: "2026-11-01", type: "Expense", category: "Travel", moneyOut: R(1000) }),
    tx({ date: "2026-12-05", type: "Expense", category: "Travel", moneyOut: R(500) }),
  ], { bank: R(10000), cash: 0, drawings: 0 }, [], { from: "2026-12-01", to: "2026-12-31" });
  assert.equal(s.opExpenses, R(500)); assert.equal(s.bank, R(8500));
});
