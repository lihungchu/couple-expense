import { formatCurrency } from "./ui.js";

export function createDailyBudgetSummary() {
  const get = (suffix) => document.getElementById(`dailyBudget${suffix}`);
  const select = get("Select");
  let summaries = [];
  function showSelection() {
    const selected = summaries.find((item) => item.id === select.value);
    get("Metrics").classList.toggle("hidden", !selected);
    get("Warning").classList.add("hidden");
    if (!selected) return;
    get("Available").textContent = formatCurrency(Math.floor(selected.todayAvailable));
    get("Spent").textContent = formatCurrency(selected.todaySpent);
    get("Remaining").textContent = formatCurrency(Math.floor(selected.todayRemaining));
    const warnings = [];
    if (selected.dailyOver > 0) warnings.push(`今日額度已超出 ${formatCurrency(Math.ceil(selected.dailyOver))}`);
    if (selected.budgetOver > 0) warnings.push(`整體預算已超支 ${formatCurrency(selected.budgetOver)}`);
    get("Warning").textContent = warnings.join("；");
    get("Warning").classList.toggle("hidden", warnings.length === 0);
  }
  select.addEventListener("change", showSelection);
  return {
    render(next, today, status = "") {
      const previous = select.value;
      summaries = status ? [] : next;
      get("Date").dateTime = today;
      get("Date").textContent = today;
      select.replaceChildren(...summaries.map((item) => new Option(item.name, item.id)));
      select.disabled = !summaries.length;
      select.value = summaries.some((item) => item.id === previous) ? previous : summaries[0]?.id || "";
      get("Status").textContent = status || (summaries.length ? "" : "目前沒有進行中的預算");
      get("Status").classList.toggle("hidden", !status && summaries.length > 0);
      get("Link").classList.toggle("hidden", Boolean(status) || summaries.length > 0);
      showSelection();
    }
  };
}
