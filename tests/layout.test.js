import { filterBudgetMonth, calculateBudgetSummaries } from "../js/stats.js";
import { initialView, normalizeView, views } from "../js/navigation.js";

export function runLayoutTests() {
  let count = 0;
  const assert = (value, label) => { if (!value) throw new Error(label); count++; };
  const make = (id, startDate, endDate, archived = false) => ({ id, startDate, endDate, archived });
  const budgets = [
    make("ongoing", "2026-12-01", "2026-12-31"),
    make("endsToday", "2026-12-01", "2026-12-15"),
    make("ended", "2026-12-01", "2026-12-14"),
    make("upcoming", "2026-12-20", "2026-12-31"),
    make("cross", "2026-11-10", "2027-01-10"),
    make("past", "2026-11-01", "2026-11-30"),
    make("future", "2027-01-01", "2027-01-31"),
    make("archived", "2026-12-01", "2026-12-31", true)
  ];
  const ids = (items) => items.map((item) => item.id).sort().join(",");
  let result = filterBudgetMonth(budgets, "2026-12", "2026-12-15");
  assert(ids(result.current) === "cross,endsToday,ongoing", "Current month excludes ended and archived");
  assert(ids(result.upcoming) === "upcoming", "Upcoming separated");
  result = filterBudgetMonth(budgets, "2026-12", "2026-12-15", true);
  assert(ids(result.current) === "cross,ended,endsToday,ongoing", "Show ended toggle");
  result = filterBudgetMonth(budgets, "2026-11", "2026-12-15", true);
  assert(ids(result.current) === "cross,past" && !result.upcoming.length, "Historical month overlap");
  result = filterBudgetMonth(budgets, "2027-01", "2026-12-15");
  assert(ids(result.current) === "cross,future", "Future month");
  assert(!filterBudgetMonth(budgets, "2025-01", "2026-12-15", true).current.length, "Empty stays empty");
  assert(!filterBudgetMonth(budgets, "", "2026-12-15").current.length, "Invalid month");
  const leap = [make("leap", "2024-02-29", "2024-03-01"), make("march", "2024-03-01", "2024-03-02")];
  assert(ids(filterBudgetMonth(leap, "2024-02", "2026-12-15", true).current) === "leap", "Leap February boundary");
  const summary = calculateBudgetSummaries([{ ...budgets[4], amount: 1000, walletIds: ["a"] }], [
    { date: "2026-11-20", walletId: "a", amount: 100 },
    { date: "2026-12-01", walletId: "a", amount: 200 }
  ], [], "2026-12-15");
  assert(filterBudgetMonth(summary, "2026-12", "2026-12-15").current[0].spent === 300, "Filtering preserves whole-period total");
  for (const view of Object.keys(views)) assert(initialView(`#${view}`, "wallet") === view, `Hash route ${view}`);
  assert(initialView("", "stats") === "stats", "Legacy preference preserved");
  assert(initialView("", "missing") === "entry", "Bad preference fallback");
  assert(initialView("#missing", "wallet") === "entry", "Bad hash fallback");
  assert(initialView("", "") === "entry", "First visit");
  assert(normalizeView("toString") === "entry", "Only own route keys");
  return `${count} layout assertions passed`;
}
