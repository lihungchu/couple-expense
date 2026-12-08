import { calculateDailyBudgetSummaries, calculateBudgetSummaries } from "../js/stats.js";

export function runDailyBudgetTests() {
  let count = 0;
  const assert = (condition, label) => { if (!condition) throw new Error(label); count++; };
  const budget = { id: "one", name: "Daily", amount: 3000, walletIds: ["cash", "credit:card"], startDate: "2026-12-01", endDate: "2026-12-17" };
  const expense = (date, amount, walletId = "cash") => ({ date, amount, walletId });
  const summarize = (expenses = [], transactions = [], today = "2026-12-08", budgets = [budget]) => calculateDailyBudgetSummaries(budgets, expenses, transactions, today);
  let result = summarize()[0];
  assert(result.todayAvailable === 300 && result.todayRemaining === 300, "3000 over 10 inclusive days");
  result = summarize([expense("2026-12-08", 100)])[0];
  assert(result.todayAvailable === 300 && result.todaySpent === 100 && result.todayRemaining === 200, "Today deducts without redistributing");
  result = summarize([expense("2026-12-08", 100)], [], "2026-12-09")[0];
  assert(result.todayAvailable === 2900 / 9 && result.todaySpent === 0, "Next day redistributes");
  result = summarize([expense("2026-12-07", 1000), expense("2026-12-08", 50)])[0];
  assert(result.todayAvailable === 200 && result.todayRemaining === 150, "Backdated spending revises allocation");
  assert(summarize([expense("2026-12-09", 1000)])[0].todayAvailable === 300, "Future spending does not affect today");
  assert(summarize([expense("2026-11-30", 1000), expense("2026-12-08", 1000, "other")])[0].todaySpent === 0, "Out-of-range and unrelated accounts excluded");
  result = summarize([expense("2026-12-08", 100), expense("2026-12-08", 50, "credit:card")])[0];
  assert(result.todaySpent === 150, "Cash and card combined");
  const transactions = [
    { type: "topup", walletId: "cash", toWalletId: "other", amount: 50, affectsBudget: true },
    { type: "topup", walletId: "other", toWalletId: "cash", amount: 100, affectsBudget: true },
    { type: "adjustment", walletId: "cash", amount: -20, affectsBudget: true },
    { type: "adjustment", walletId: "cash", amount: 100, affectsBudget: true },
    { type: "adjustment", walletId: "cash", amount: -100, affectsBudget: false },
    ...["income", "transfer", "creditCardPayment", "expense"].map((type) => ({ type, walletId: "cash", amount: 100, affectsBudget: true }))
  ].map((entry) => ({ ...entry, date: "2026-12-08" }));
  result = summarize([expense("2026-12-08", 100)], transactions)[0];
  assert(result.todaySpent === 170, "Shared attribution excludes repayments and expense mirror entries");
  assert(calculateBudgetSummaries([budget], [expense("2026-12-08", 100)], [], "2026-12-08", transactions)[0].spent === 170, "Full-period and daily attribution agree");
  result = summarize([expense("2026-12-08", 350)])[0];
  assert(result.todayRemaining === 0 && result.dailyOver === 50 && result.budgetOver === 0, "Daily overspend distinct from overall");
  result = summarize([expense("2026-12-07", 3100), expense("2026-12-08", 50)])[0];
  assert(result.todayAvailable === 0 && result.budgetOver === 150 && result.dailyOver === 50, "Prior overspend clamps availability");
  assert(summarize([], [], "2026-12-17")[0].todayAvailable === 3000, "Ending today remains active with one day");
  assert(summarize([], [], "2026-12-18").length === 0, "Expired excluded");
  assert(summarize([], [], "2026-11-30").length === 0, "Not started excluded");
  assert(summarize([], [], "2026-12-08", [{ ...budget, archived: true }]).length === 0, "Archived excluded");
  assert(summarize([], [], "2026-12-08", []).length === 0, "Empty stays empty");
  const cross = { ...budget, id: "cross", startDate: "2026-11-01", endDate: "2026-12-09" };
  assert(summarize([], [], "2026-12-08", [budget, cross])[0].id === "cross", "Cross-month valid and nearest ending first");
  assert(summarize([expense("2026-12-08", 200)])[0].todayRemaining === 100, "Edited amount reflected");
  assert(summarize([])[0].todayRemaining === 300, "Deleted expense restores remainder");
  assert(summarize([], [], "2026-12-08", [{ ...budget, amount: 1001 }])[0].todayAvailable === 100.1, "Calculation keeps precision");
  return `${count} daily budget assertions passed`;
}
