export function normalizePayer(payer) {
  if (payer === "Lihung" || payer === "龍") {
    return "龍";
  }

  if (payer === "女友" || payer === "卡皮巴拉") {
    return "卡皮巴拉";
  }

  return payer || "";
}

export function filterExpensesByMonth(expenses, month) {
  if (!month) {
    return expenses;
  }

  return expenses.filter((expense) => String(expense.date || "").startsWith(month));
}

export function getExpenseMonths(expenses) {
  return [...new Set(
    expenses
      .map((expense) => String(expense.date || "").slice(0, 7))
      .filter((month) => /^\d{4}-\d{2}$/.test(month))
  )].sort((a, b) => b.localeCompare(a));
}

export function filterExpensesByDate(expenses, date) {
  if (!date) {
    return [];
  }

  return expenses.filter((expense) => expense.date === date);
}

export function getExpenseDates(expenses) {
  return [...new Set(
    expenses
      .map((expense) => String(expense.date || ""))
      .filter((date) => /^\d{4}-\d{2}-\d{2}$/.test(date))
  )].sort((a, b) => b.localeCompare(a));
}

export function calculateStats(expenses) {
  const categoryMap = new Map();
  const payerTotals = {
    "龍": 0,
    "卡皮巴拉": 0
  };

  let total = 0;

  expenses.forEach((expense) => {
    const amount = Number(expense.amount || 0);
    const category = expense.category || "其他";
    const payer = normalizePayer(expense.payer);

    total += amount;
    categoryMap.set(category, (categoryMap.get(category) || 0) + amount);

    if (payer in payerTotals) {
      payerTotals[payer] += amount;
    }
  });

  const categories = [...categoryMap.entries()]
    .map(([name, amount]) => ({
      name,
      amount,
      percent: total > 0 ? amount / total : 0
    }))
    .sort((a, b) => b.amount - a.amount);

  return {
    total,
    payerTotals,
    categories
  };
}

export function calculateCategoryStats(expenses, walletId = "") {
  const filteredExpenses = walletId
    ? expenses.filter((expense) => expense.walletId === walletId)
    : expenses;
  const categoryTotals = new Map();
  let total = 0;

  filteredExpenses.forEach((expense) => {
    const amount = Number(expense.amount || 0);
    const category = expense.category || "其他";

    total += amount;
    categoryTotals.set(category, (categoryTotals.get(category) || 0) + amount);
  });

  const categories = [...categoryTotals.entries()]
    .map(([name, amount]) => ({
      name,
      amount,
      percent: total > 0 ? amount / total : 0
    }))
    .sort((a, b) => b.amount - a.amount);

  return {
    total,
    categories,
    topCategory: categories[0] || null,
    categoryCount: categories.length
  };
}

export function isDateInRange(date, startDate, endDate) {
  return Boolean(date && startDate && endDate && date >= startDate && date <= endDate);
}

export function filterBudgetMonth(budgets, month, today, showEnded = false) {
  const result = { current: [], upcoming: [] };
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return result;
  const first = `${month}-01`;
  const [year, number] = month.split("-").map(Number);
  const last = `${month}-${new Date(year, number, 0).getDate()}`;
  budgets.forEach((budget) => {
    if (budget.archived || budget.startDate > last || budget.endDate < first) return;
    if (budget.endDate < today && !showEnded) return;
    const target = month === today.slice(0, 7) && budget.startDate > today ? result.upcoming : result.current;
    target.push(budget);
  });
  return result;
}

function budgetSpending(budget, expenses, transactions) {
  const matches = (entry) => isDateInRange(entry.date, budget.startDate, budget.endDate)
    && (budget.walletIds || []).includes(entry.walletId || "__unlinked__");
  const entries = expenses.filter(matches).map((entry) => ({ date: entry.date, amount: Number(entry.amount || 0) }));
  transactions.filter(matches).forEach((entry) => {
    if (entry.affectsBudget !== true) return;
    if (entry.type === "topup") entries.push({ date: entry.date, amount: Number(entry.amount || 0) });
    if (entry.type === "adjustment" && Number(entry.amount) < 0) entries.push({ date: entry.date, amount: -Number(entry.amount) });
  });
  return entries;
}

export function calculateDailyBudgetSummaries(budgets, expenses, transactions, today) {
  return budgets.filter((budget) => !budget.archived && isDateInRange(today, budget.startDate, budget.endDate))
    .map((budget) => {
      const entries = budgetSpending(budget, expenses, transactions);
      const beforeToday = entries.reduce((sum, entry) => sum + (entry.date < today ? entry.amount : 0), 0);
      const todaySpent = entries.reduce((sum, entry) => sum + (entry.date === today ? entry.amount : 0), 0);
      const todayAvailable = Math.max(0, Number(budget.amount) - beforeToday) / calculateDaysLeft(today, budget.endDate);
      const totalSpent = entries.reduce((sum, entry) => sum + entry.amount, 0);
      return { ...budget, todayAvailable, todaySpent, todayRemaining: Math.max(0, todayAvailable - todaySpent),
        dailyOver: Math.max(0, todaySpent - todayAvailable), budgetOver: Math.max(0, totalSpent - Number(budget.amount)) };
    }).sort((a, b) => a.endDate.localeCompare(b.endDate) || String(a.id).localeCompare(String(b.id)));
}

export function calculateBudgetSummaries(budgets, expenses, wallets, today, walletTransactions = []) {
  const walletMap = new Map(wallets.map((wallet) => [wallet.id, wallet]));

  return budgets
    .filter((budget) => !budget.archived)
    .map((budget) => {
      const walletIds = budget.walletIds || [];
      const spent = budgetSpending(budget, expenses, walletTransactions).reduce((sum, entry) => sum + entry.amount, 0);
      const amount = Number(budget.amount || 0);
      const remaining = amount - spent;
      const daysLeft = calculateDaysLeft(today, budget.endDate);
      const isExpired = Boolean(today && budget.endDate && today > budget.endDate);
      const dailyAvailable = remaining > 0 && !isExpired ? remaining / daysLeft : 0;
      const walletNames = walletIds.map((walletId) => walletMap.get(walletId)?.name || "未連動錢包");

      return {
        ...budget,
        amount,
        spent,
        remaining,
        overAmount: remaining < 0 ? Math.abs(remaining) : 0,
        daysLeft,
        dailyAvailable,
        isExpired,
        walletNames
      };
    })
    .sort((a, b) => String(a.endDate).localeCompare(String(b.endDate)));
}

function calculateDaysLeft(today, endDate) {
  const todayDate = new Date(`${today}T00:00:00Z`);
  const end = new Date(`${endDate}T00:00:00Z`);
  const diffDays = Math.floor((end - todayDate) / 86400000) + 1;

  return Math.max(diffDays, 1);
}
