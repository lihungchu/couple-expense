import {
  auth,
  googleProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut
} from "./firebase.js";
import {
  subscribeExpenses
} from "./expenses.js";
import {
  archiveWallet,
  createDefaultWallets,
  createExpenseWithWallet,
  createWallet,
  createWalletTransaction,
  removeManualWalletTransaction,
  removeExpenseWithWallet,
  saveManualWalletTransaction,
  saveExpenseWithWallet,
  subscribeWallets,
  subscribeWalletTransactions
} from "./wallets.js";
import {
  calculateBudgetSummaries,
  calculateDailyBudgetSummaries,
  calculateCategoryStats,
  filterExpensesByDate,
  filterExpensesByMonth,
  filterBudgetMonth,
  getExpenseDates
} from "./stats.js";
import {
  archiveBudget,
  createBudget,
  saveBudget,
  subscribeBudgets
} from "./budgets.js";
import {
  applyTheme,
  closeEditDialog,
  currentMonthString,
  dom,
  getNextTheme,
  getBudgetFromForm,
  getExpenseFromForm,
  getManualWalletTransactionFromForm,
  getWalletFromForm,
  getWalletTransactionFromForm,
  openBudgetEdit,
  openEditDialog,
  openManualWalletTransactionDialog,
  closeManualWalletTransactionDialog,
  renderExpenses,
  renderBudgetWalletOptions,
  renderExpenseDateFilter,
  renderBudgets,
  renderStatsWalletOptions,
  renderStats,
  getWalletTransactionDates,
  renderWalletTransactionDateFilter,
  renderWalletOptions,
  renderWallets,
  renderWalletTransactions,
  resetAddForm,
  resetBudgetForm,
  resetWalletForm,
  resetWalletTransactionForm,
  setWalletBusy,
  setWalletStatus,
  setActiveView,
  setBudgetStatus,
  setSignedInView,
  setSignedOutView,
  todayString,
  updateManualWalletTransactionMode,
  updateWalletTransactionMode
} from "./ui.js";

import { createCreditUI } from "./credit-ui.js";
import { createDailyBudgetSummary } from "./daily-budget.js";
import { setupLayout, installFormLocks } from "./layout.js";
import { startNavigation, transactionViews, views } from "./navigation.js";

const layout = setupLayout(dom);
const unlockForm = installFormLocks();
const dailyBudget = createDailyBudgetSummary();
const dailySources = { budgets: "pending", expenses: "pending", transactions: "pending" };
const creditUI = createCreditUI(document.getElementById("creditCardSection"), (cards) => {
  allCreditCards = cards;
  refreshWalletView(); refreshView();
});
let allCreditCards = [];
function allAccounts() {
  return [...allWallets, ...allCreditCards.map((card) => ({ ...card, id: `credit:${card.id}`, name: `${card.name}（信用卡）`, isCredit: true }))];
}
let allExpenses = [];
let allWallets = [];
let allWalletTransactions = [];
let allBudgets = [];
let unsubscribeExpenses = null;
let unsubscribeWallets = null;
let unsubscribeWalletTransactions = null;
let unsubscribeBudgets = null;
const WALLET_TRANSACTION_PAGE_SIZE = 20;
let walletTransactionLimit = WALLET_TRANSACTION_PAGE_SIZE;

const savedMode = localStorage.getItem("mode");
localStorage.removeItem("theme");
sessionStorage.removeItem("sw-refreshing");

dom.date.value = todayString();
dom.monthFilter.value = currentMonthString();
dom.walletTransactionDate.value = todayString();
dom.budgetStartDate.value = todayString();
dom.budgetEndDate.value = todayString();
updateWalletTransactionMode();
applyTheme(savedMode || "capybara");
const transactionDrafts = new Map();
const budgetMonth = document.getElementById("budgetMonthFilter");
const budgetShowEnded = document.getElementById("budgetShowEnded");
const upcomingList = document.getElementById("upcomingBudgetList");
budgetMonth.value = currentMonthString();
const navigate = startNavigation((view, previous) => {
  if (view !== previous && transactionViews.includes(previous)) {
    transactionDrafts.set(previous, [...dom.walletTransactionForm.elements].filter((field) => field.id).map((field) => [field.id, field.value, field.checked]));
  }
  if (transactionViews.includes(view)) {
    document.querySelector(`[data-view="${view}"]`).append(dom.walletTransactionForm);
    if (view !== previous) {
      dom.walletTransactionForm.reset();
      dom.walletTransactionDate.value = todayString();
      dom.walletTransactionType.value = view;
      renderWalletOptions(allAccounts());
      for (const [id, value, checked] of transactionDrafts.get(view) || []) {
        const field = document.getElementById(id); field.value = value; field.checked = checked;
      }
    }
    dom.walletTransactionType.value = view;
    updateWalletTransactionMode();
    renderWalletOptions(allAccounts());
    dom.walletTransactionForm.querySelector('[type="submit"]').textContent = `新增${views[view]}`;
  }
  setActiveView(view);
  document.title = `${views[view]} · 情侶共同記帳`;
  window.scrollTo({ top: 0, behavior: "instant" });
  if (view === "stats") requestAnimationFrame(refreshView);
});
budgetMonth.addEventListener("change", () => {
  if (!budgetMonth.value) budgetMonth.value = currentMonthString();
  budgetShowEnded.checked = budgetMonth.value < currentMonthString();
  refreshBudgetView();
});
budgetShowEnded.addEventListener("change", refreshBudgetView);
document.getElementById("newBudgetBtn").addEventListener("click", () => {
  resetBudgetForm(); renderBudgetWalletOptions(allAccounts()); layout.budgetDialog.showModal();
});

dom.loginBtn.addEventListener("click", async () => {
  try {
    await signInWithPopup(auth, googleProvider);
  } catch (error) {
    alert(`登入失敗：${error.message}`);
  }
});

dom.logoutBtn.addEventListener("click", async () => {
  await signOut(auth);
});

dom.themeToggle.addEventListener("click", () => {
  const currentTheme = document.documentElement.dataset.mode || "capybara";
  const nextTheme = getNextTheme(currentTheme);
  localStorage.setItem("mode", nextTheme);
  applyTheme(nextTheme);
  refreshView();
});

dom.expenseForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (!allAccounts().some((wallet) => !wallet.archived)) {
    alert("請先新增錢包，再新增支出");
    unlockForm(dom.expenseForm);
    return;
  }

  try {
    await createExpenseWithWallet(getExpenseFromForm({
      date: dom.date,
      amount: dom.amount,
      category: dom.category,
      payer: dom.payer,
      walletId: dom.walletId,
      note: dom.note
    }));
    resetAddForm();
  } catch (error) {
    alert(error.message);
  } finally {
    unlockForm(dom.expenseForm);
  }
});

dom.monthFilter.addEventListener("change", refreshView);
dom.statsWalletFilter.addEventListener("change", refreshView);
dom.expenseDateFilter.addEventListener("change", refreshExpenseList);

dom.walletTransactionType.addEventListener("change", () => {
  updateWalletTransactionMode();
  renderWalletOptions(allAccounts());
});
dom.editWalletTransactionType.addEventListener("change", updateManualWalletTransactionMode);

dom.createDefaultWalletsBtn.addEventListener("click", async () => {
  setWalletBusy(true);
  setWalletStatus("正在建立預設錢包...");

  try {
    await createDefaultWallets();
    setWalletStatus("預設錢包已建立，正在同步列表...", "success");
  } catch (error) {
    setWalletStatus(getWalletErrorMessage(error), "error");
  } finally {
    setWalletBusy(false);
  }
});

dom.walletForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  setWalletBusy(true);
  setWalletStatus("正在新增錢包...");

  try {
    await createWallet(getWalletFromForm());
    resetWalletForm();
    layout.walletDialog.close();
    setWalletStatus("錢包已新增，正在同步列表...", "success");
  } catch (error) {
    setWalletStatus(getWalletErrorMessage(error), "error");
    alert(getWalletErrorMessage(error));
  } finally {
    unlockForm(dom.walletForm);
    setWalletBusy(false);
  }
});

dom.walletTransactionForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  try {
    const entry = getWalletTransactionFromForm();
    await createWalletTransaction(entry);
    resetWalletTransactionForm();
    dom.walletTransactionDateFilter.value = entry.date || todayString();
    dom.walletTransactionFilter.value = ["income", "transfer", "topup", "adjustment"].includes(entry.type) ? "editable" : entry.type;
    walletTransactionLimit = WALLET_TRANSACTION_PAGE_SIZE;
    refreshWalletView();
  } catch (error) {
    alert(error.message);
  } finally {
    unlockForm(dom.walletTransactionForm);
  }
});

dom.walletTransactionFilter.addEventListener("change", () => {
  walletTransactionLimit = WALLET_TRANSACTION_PAGE_SIZE;
  refreshWalletView();
});

dom.walletTransactionDateFilter.addEventListener("change", () => {
  walletTransactionLimit = WALLET_TRANSACTION_PAGE_SIZE;
  refreshWalletView();
});

dom.showMoreWalletTransactionsBtn.addEventListener("click", () => {
  walletTransactionLimit += WALLET_TRANSACTION_PAGE_SIZE;
  refreshWalletView();
});

dom.walletTransactionList.addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-action]");

  if (!button) {
    return;
  }

  const entry = allWalletTransactions.find((item) => item.id === button.dataset.id);

  if (!entry) {
    return;
  }

  if (button.dataset.action === "edit-wallet-transaction") {
    openManualWalletTransactionDialog(entry, allWallets);
    return;
  }

  if (button.dataset.action === "delete-wallet-transaction") {
    const confirmed = confirm("確定要刪除這筆錢包流水嗎？錢包餘額會自動回復。");

    if (confirmed) {
      try {
        await removeManualWalletTransaction(entry);
      } catch (error) {
        alert(error.message);
      }
    }
  }
});

dom.walletTransactionEditForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  try {
    await saveManualWalletTransaction(
      dom.editWalletTransactionId.value,
      getManualWalletTransactionFromForm()
    );
    closeManualWalletTransactionDialog();
  } catch (error) {
    alert(error.message);
  } finally {
    unlockForm(dom.walletTransactionEditForm);
  }
});

dom.budgetForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  try {
    const budget = getBudgetFromForm();

    if (dom.budgetId.value) {
      await saveBudget(dom.budgetId.value, budget);
      setBudgetStatus("預算已更新", "success");
    } else {
      await createBudget(budget);
      setBudgetStatus("預算已新增", "success");
    }

    resetBudgetForm();
    layout.budgetDialog.close();
  } catch (error) {
    setBudgetStatus(getBudgetErrorMessage(error), "error");
    alert(getBudgetErrorMessage(error));
  } finally {
    unlockForm(dom.budgetForm);
  }
});

dom.cancelBudgetEditBtn.addEventListener("click", () => { resetBudgetForm(); layout.budgetDialog.close(); });

layout.budgetPage.addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-action]");

  if (!button) {
    return;
  }

  const budget = allBudgets.find((item) => item.id === button.dataset.id);

  if (!budget) {
    return;
  }

  if (button.dataset.action === "edit-budget") {
    renderBudgetWalletOptions(allAccounts());
    openBudgetEdit(budget);
    layout.budgetDialog.showModal();
    return;
  }

  if (button.dataset.action === "archive-budget") {
    const confirmed = confirm("確定要封存這個預算嗎？");

    if (confirmed) {
      await archiveBudget(budget.id);
    }
  }
});

dom.walletList.addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-action]");

  if (!button) {
    return;
  }

  if (button.dataset.action === "topup-wallet") {
    navigate("topup");
    dom.walletTransactionType.value = "topup";
    updateWalletTransactionMode();
    renderWalletOptions(allAccounts());
    dom.transactionToWalletId.value = button.dataset.id;
    dom.walletTransactionDate.value = todayString();
    dom.walletTransactionAmount.focus();
    dom.walletTransactionForm.scrollIntoView({ behavior: "smooth", block: "center" });
    return;
  }

  if (button.dataset.action !== "archive-wallet") {
    return;
  }

  const confirmed = confirm("確定要封存這個錢包嗎？封存後不會出現在新交易選單，但歷史紀錄會保留。");

  if (confirmed) {
    await archiveWallet(button.dataset.id);
  }
});

dom.expenseList.addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-action]");

  if (!button) {
    return;
  }

  const expense = allExpenses.find((item) => item.id === button.dataset.id);

  if (!expense) {
    return;
  }

  if (button.dataset.action === "edit") {
    openEditDialog(expense, allAccounts());
    return;
  }

  if (button.dataset.action === "delete") {
    const confirmed = confirm(`確定要刪除「${expense.note || expense.category || "這筆支出"}」嗎？`);

    if (confirmed) {
      await removeExpenseWithWallet(expense.id);
    }
  }
});

dom.editForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  try {
    await saveExpenseWithWallet(dom.editId.value, getExpenseFromForm({
      date: dom.editDate,
      amount: dom.editAmount,
      category: dom.editCategory,
      payer: dom.editPayer,
      walletId: dom.editWalletId,
      note: dom.editNote
    }));
    closeEditDialog();
  } catch (error) {
    alert(error.message);
  } finally {
    unlockForm(dom.editForm);
  }
});

dom.closeEditBtn.addEventListener("click", closeEditDialog);
dom.cancelEditBtn.addEventListener("click", closeEditDialog);
dom.closeWalletTransactionEditBtn.addEventListener("click", closeManualWalletTransactionDialog);
dom.cancelWalletTransactionEditBtn.addEventListener("click", closeManualWalletTransactionDialog);

onAuthStateChanged(auth, (user) => {
  Object.keys(dailySources).forEach((key) => { dailySources[key] = "pending"; });
  dailyBudget.render([], todayString(), "載入中...");
  creditUI.start(user);
  if (unsubscribeExpenses) {
    unsubscribeExpenses();
    unsubscribeExpenses = null;
  }

  if (unsubscribeWallets) {
    unsubscribeWallets();
    unsubscribeWallets = null;
  }

  if (unsubscribeWalletTransactions) {
    unsubscribeWalletTransactions();
    unsubscribeWalletTransactions = null;
  }

  if (unsubscribeBudgets) {
    unsubscribeBudgets();
    unsubscribeBudgets = null;
  }

  if (!user) {
    allExpenses = [];
    allWallets = [];
    allWalletTransactions = [];
    allBudgets = [];
    transactionDrafts.clear();
    document.querySelectorAll("dialog[open]").forEach((dialog) => dialog.close());
    document.querySelectorAll("form").forEach((form) => { form.reset(); unlockForm(form); });
    resetAddForm(); resetBudgetForm(); resetWalletTransactionForm();
    if (transactionViews.includes(location.hash.slice(1))) dom.walletTransactionType.value = location.hash.slice(1);
    updateWalletTransactionMode();
    renderBudgetWalletOptions([]);
    budgetMonth.value = currentMonthString(); budgetShowEnded.checked = false;
    upcomingList.replaceChildren();
    document.getElementById("upcomingBudgets").open = false;
    document.getElementById("upcomingBudgets").classList.add("hidden");
    setSignedOutView();
    return;
  }

  setSignedInView(user);

  unsubscribeExpenses = subscribeExpenses(
    (expenses) => {
      dailySources.expenses = "ready";
      allExpenses = expenses;
      creditUI.setExpenses(expenses);
      refreshView();
    },
    (error) => {
      dailySources.expenses = "error"; refreshDailyBudget();
      alert(`讀取資料失敗：${error.message}`);
    }
  );

  unsubscribeWallets = subscribeWallets(
    (wallets) => {
      allWallets = wallets;
      creditUI.setWallets(wallets);
      if (wallets.length > 0) {
        setWalletStatus("");
      }
      refreshWalletView();
      refreshView();
    },
    (error) => {
      setWalletStatus(getWalletErrorMessage(error), "error");
    }
  );

  unsubscribeWalletTransactions = subscribeWalletTransactions(
    (transactions) => {
      dailySources.transactions = "ready";
      allWalletTransactions = transactions;
      refreshWalletView();
    },
    (error) => {
      dailySources.transactions = "error"; refreshDailyBudget();
      setWalletStatus(getWalletErrorMessage(error), "error");
    }
  );

  unsubscribeBudgets = subscribeBudgets(
    (budgets) => {
      dailySources.budgets = "ready";
      allBudgets = budgets;
      refreshBudgetView();
    },
    (error) => {
      dailySources.budgets = "error"; refreshDailyBudget();
      setBudgetStatus(getBudgetErrorMessage(error), "error");
    }
  );
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    registerServiceWorker();
  });
}

function registerServiceWorker() {
  let refreshing = false;

  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (refreshing || sessionStorage.getItem("sw-refreshing") === "true") {
      return;
    }

    refreshing = true;
    sessionStorage.setItem("sw-refreshing", "true");
    window.location.reload();
  });

  navigator.serviceWorker.register("sw.js")
    .then((registration) => {
      registration.update().catch(() => {});

      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") {
          registration.update().catch(() => {});
        }
      });
    })
    .catch(() => {});
}

function refreshView() {
  const filteredExpenses = filterExpensesByMonth(allExpenses, dom.monthFilter.value);
  const stats = calculateCategoryStats(filteredExpenses, dom.statsWalletFilter.value);

  renderStats(stats);
  refreshExpenseList();
  refreshBudgetView();
}

function refreshExpenseList() {
  const selectedDate = renderExpenseDateFilter(
    getExpenseDates(allExpenses),
    dom.expenseDateFilter.value || todayString()
  );
  const visibleExpenses = selectedDate ? filterExpensesByDate(allExpenses, selectedDate) : [];

  renderExpenses(visibleExpenses, allAccounts());
}

function refreshWalletView() {
  const selectedTransactionDate = renderWalletTransactionDateFilter(
    getWalletTransactionDates(allWalletTransactions),
    dom.walletTransactionDateFilter.value || todayString()
  );

  renderWallets(allWallets);
  renderWalletOptions(allAccounts());
  renderBudgetWalletOptions(allAccounts());
  renderStatsWalletOptions(allAccounts());
  renderWalletTransactions(allWalletTransactions, allAccounts(), {
    date: selectedTransactionDate,
    filter: dom.walletTransactionFilter.value,
    limit: walletTransactionLimit
  });
  refreshBudgetView();
}

function getWalletErrorMessage(error) {
  const message = error?.message || String(error);

  if (error?.code === "permission-denied" || message.includes("Missing or insufficient permissions")) {
    return "錢包讀寫被 Firestore 規則擋住了。請到 Firebase Console > Firestore Database > Rules，貼上 firestore.rules 內容並發布；GitHub Pages 不會自動發布規則。";
  }

  return `錢包操作失敗：${message}`;
}

function refreshBudgetView() {
  refreshDailyBudget();
  const summaries = calculateBudgetSummaries(
    allBudgets,
    allExpenses,
    allAccounts(),
    todayString(),
    allWalletTransactions
  );

  const visible = filterBudgetMonth(summaries, budgetMonth.value, todayString(), budgetShowEnded.checked);
  renderBudgets(visible.current);
  renderBudgets(visible.upcoming, upcomingList);
  document.getElementById("upcomingBudgets").classList.toggle("hidden", !visible.upcoming.length);
}

function refreshDailyBudget() {
  const sources = Object.values(dailySources);
  const status = sources.includes("error") ? "今日預算讀取失敗，請重新載入頁面。"
    : sources.includes("pending") ? "載入中..." : "";
  const today = todayString();
  dailyBudget.render(status ? [] : calculateDailyBudgetSummaries(allBudgets, allExpenses, allWalletTransactions, today), today, status);
}

let dailyRefreshTimer;
function scheduleDailyRefresh() {
  clearTimeout(dailyRefreshTimer);
  const now = new Date();
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  dailyRefreshTimer = setTimeout(() => { refreshBudgetView(); scheduleDailyRefresh(); }, midnight - now + 100);
}
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") { refreshBudgetView(); scheduleDailyRefresh(); }
});
window.addEventListener("pageshow", () => { refreshBudgetView(); scheduleDailyRefresh(); });
scheduleDailyRefresh();

function getBudgetErrorMessage(error) {
  const message = error?.message || String(error);

  if (error?.code === "permission-denied" || message.includes("Missing or insufficient permissions")) {
    return "預算讀寫被 Firestore 規則擋住了。請到 Firebase Console > Firestore Database > Rules，加入 budgets 規則並發布。";
  }

  return `預算操作失敗：${message}`;
}
