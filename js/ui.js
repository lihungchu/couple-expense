import { chartColors, drawPieChart } from "./chart.js";
import { normalizePayer } from "./stats.js";

const modes = {
  capybara: {
    next: "dragon",
    button: "切換到龍模式",
    label: "卡皮巴拉模式",
    title: "柔柔地一起記帳",
    description: "淺紫和淺黃色的療癒帳本，把共同花費整理得輕鬆一點。",
    image: "assets/illustrations/capybara-mode.png?v=4",
    alt: "可愛卡皮巴拉插圖"
  },
  dragon: {
    next: "capybara",
    button: "切換到卡皮巴拉模式",
    label: "龍模式",
    title: "帥氣地掌控花費",
    description: "黑紅閃電風格的共同帳本，讓每一筆支出都俐落有氣勢。",
    image: "assets/illustrations/dragon-mode.png?v=4",
    alt: "黑紅閃電龍插圖"
  }
};

const currencyFormatter = new Intl.NumberFormat("zh-TW", {
  style: "currency",
  currency: "TWD",
  maximumFractionDigits: 0
});

export const dom = {
  loginBtn: document.getElementById("loginBtn"),
  logoutBtn: document.getElementById("logoutBtn"),
  userInfo: document.getElementById("userInfo"),
  appArea: document.getElementById("appArea"),
  appViews: [...document.querySelectorAll("[data-view]")],
  bottomNavButtons: [...document.querySelectorAll("[data-target-view]")],
  expenseForm: document.getElementById("expenseForm"),
  date: document.getElementById("date"),
  amount: document.getElementById("amount"),
  category: document.getElementById("category"),
  payer: document.getElementById("payer"),
  walletId: document.getElementById("walletId"),
  note: document.getElementById("note"),
  walletForm: document.getElementById("walletForm"),
  walletName: document.getElementById("walletName"),
  walletOwner: document.getElementById("walletOwner"),
  walletInitialBalance: document.getElementById("walletInitialBalance"),
  walletList: document.getElementById("walletList"),
  walletStatus: document.getElementById("walletStatus"),
  createDefaultWalletsBtn: document.getElementById("createDefaultWalletsBtn"),
  walletSubmitBtn: document.getElementById("walletSubmitBtn"),
  walletTransactionForm: document.getElementById("walletTransactionForm"),
  walletTransactionType: document.getElementById("walletTransactionType"),
  transactionWalletId: document.getElementById("transactionWalletId"),
  transactionToWalletId: document.getElementById("transactionToWalletId"),
  toWalletField: document.getElementById("toWalletField"),
  walletTransactionAmountLabel: document.getElementById("walletTransactionAmountLabel"),
  walletTransactionAmount: document.getElementById("walletTransactionAmount"),
  walletTransactionDate: document.getElementById("walletTransactionDate"),
  walletTransactionNote: document.getElementById("walletTransactionNote"),
  walletTransactionBudgetField: document.getElementById("walletTransactionBudgetField"),
  walletTransactionAffectsBudget: document.getElementById("walletTransactionAffectsBudget"),
  walletTransactionDateFilter: document.getElementById("walletTransactionDateFilter"),
  walletTransactionFilter: document.getElementById("walletTransactionFilter"),
  walletTransactionList: document.getElementById("walletTransactionList"),
  showMoreWalletTransactionsBtn: document.getElementById("showMoreWalletTransactionsBtn"),
  walletTransactionEditDialog: document.getElementById("walletTransactionEditDialog"),
  walletTransactionEditForm: document.getElementById("walletTransactionEditForm"),
  editWalletTransactionId: document.getElementById("editWalletTransactionId"),
  editWalletTransactionType: document.getElementById("editWalletTransactionType"),
  editTransactionWalletId: document.getElementById("editTransactionWalletId"),
  editTransactionToWalletId: document.getElementById("editTransactionToWalletId"),
  editToWalletField: document.getElementById("editToWalletField"),
  editWalletTransactionAmountLabel: document.getElementById("editWalletTransactionAmountLabel"),
  editWalletTransactionAmount: document.getElementById("editWalletTransactionAmount"),
  editWalletTransactionDate: document.getElementById("editWalletTransactionDate"),
  editWalletTransactionNote: document.getElementById("editWalletTransactionNote"),
  editWalletTransactionBudgetField: document.getElementById("editWalletTransactionBudgetField"),
  editWalletTransactionAffectsBudget: document.getElementById("editWalletTransactionAffectsBudget"),
  closeWalletTransactionEditBtn: document.getElementById("closeWalletTransactionEditBtn"),
  cancelWalletTransactionEditBtn: document.getElementById("cancelWalletTransactionEditBtn"),
  monthFilter: document.getElementById("monthFilter"),
  statsWalletFilter: document.getElementById("statsWalletFilter"),
  monthlyTotal: document.getElementById("monthlyTotal"),
  topWalletTotal: document.getElementById("topWalletTotal"),
  walletCountTotal: document.getElementById("walletCountTotal"),
  budgetStatus: document.getElementById("budgetStatus"),
  budgetList: document.getElementById("budgetList"),
  budgetForm: document.getElementById("budgetForm"),
  budgetId: document.getElementById("budgetId"),
  budgetName: document.getElementById("budgetName"),
  budgetAmount: document.getElementById("budgetAmount"),
  budgetStartDate: document.getElementById("budgetStartDate"),
  budgetEndDate: document.getElementById("budgetEndDate"),
  budgetWalletChecklist: document.getElementById("budgetWalletChecklist"),
  budgetSubmitBtn: document.getElementById("budgetSubmitBtn"),
  cancelBudgetEditBtn: document.getElementById("cancelBudgetEditBtn"),
  themeBadge: document.getElementById("themeBadge"),
  themeTitle: document.getElementById("themeTitle"),
  themeDescription: document.getElementById("themeDescription"),
  modeIllustration: document.getElementById("modeIllustration"),
  categoryStats: document.getElementById("categoryStats"),
  categoryChart: document.getElementById("categoryChart"),
  chartEmpty: document.getElementById("chartEmpty"),
  expenseDateFilter: document.getElementById("expenseDateFilter"),
  expenseList: document.getElementById("expenseList"),
  recordCount: document.getElementById("recordCount"),
  editDialog: document.getElementById("editDialog"),
  editForm: document.getElementById("editForm"),
  editId: document.getElementById("editId"),
  editDate: document.getElementById("editDate"),
  editAmount: document.getElementById("editAmount"),
  editCategory: document.getElementById("editCategory"),
  editPayer: document.getElementById("editPayer"),
  editWalletId: document.getElementById("editWalletId"),
  editNote: document.getElementById("editNote"),
  closeEditBtn: document.getElementById("closeEditBtn"),
  cancelEditBtn: document.getElementById("cancelEditBtn"),
  themeToggle: document.getElementById("themeToggle")
};

export function todayString() {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

export function currentMonthString() {
  return todayString().slice(0, 7);
}

export function formatCurrency(amount) {
  return currencyFormatter.format(Number(amount || 0));
}

export function getExpenseFromForm(formElements) {
  const amount = Number(formElements.amount.value);

  if (!formElements.date.value) {
    throw new Error("請選擇日期");
  }

  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error("請輸入正確金額");
  }

  if (!formElements.walletId.value) {
    throw new Error("請選擇付款錢包");
  }

  return {
    date: formElements.date.value,
    amount,
    category: formElements.category.value,
    payer: formElements.payer.value,
    walletId: formElements.walletId.value,
    note: formElements.note.value.trim()
  };
}

export function getWalletFromForm() {
  const name = dom.walletName.value.trim();
  const initialBalance = Number(dom.walletInitialBalance.value || 0);

  if (!name) {
    throw new Error("請輸入錢包名稱");
  }

  if (!Number.isFinite(initialBalance)) {
    throw new Error("請輸入正確初始餘額");
  }

  return {
    name,
    owner: dom.walletOwner.value,
    initialBalance,
    date: todayString()
  };
}

export function getWalletTransactionFromForm() {
  const type = dom.walletTransactionType.value;
  const amount = Number(dom.walletTransactionAmount.value);

  if (!dom.transactionWalletId.value) {
    throw new Error("請選擇來源錢包");
  }

  if (!Number.isFinite(amount) || (type === "adjustment" ? amount < 0 : amount <= 0)) {
    throw new Error("請輸入正確金額");
  }

  if (["transfer", "topup"].includes(type) && !dom.transactionToWalletId.value) {
    throw new Error("請選擇目標錢包");
  }

  if (["transfer", "topup"].includes(type) && dom.transactionWalletId.value === dom.transactionToWalletId.value) {
    throw new Error("來源錢包和目標錢包不能相同");
  }

  return {
    type,
    walletId: dom.transactionWalletId.value,
    toWalletId: ["transfer", "topup"].includes(type) ? dom.transactionToWalletId.value : "",
    amount,
    date: dom.walletTransactionDate.value || todayString(),
    note: dom.walletTransactionNote.value.trim(),
    affectsBudget: type === "topup" || (type === "adjustment" && dom.walletTransactionAffectsBudget.checked)
  };
}

export function getManualWalletTransactionFromForm() {
  const type = dom.editWalletTransactionType.value;
  const amount = Number(dom.editWalletTransactionAmount.value);

  if (!dom.editTransactionWalletId.value) {
    throw new Error("請選擇來源錢包");
  }

  if (!Number.isFinite(amount) || (type === "adjustment" ? amount < 0 : amount <= 0)) {
    throw new Error("請輸入正確金額");
  }

  if (["transfer", "topup"].includes(type) && !dom.editTransactionToWalletId.value) {
    throw new Error("請選擇目標錢包");
  }

  if (["transfer", "topup"].includes(type) && dom.editTransactionWalletId.value === dom.editTransactionToWalletId.value) {
    throw new Error("來源錢包和目標錢包不能相同");
  }

  return {
    type,
    walletId: dom.editTransactionWalletId.value,
    toWalletId: ["transfer", "topup"].includes(type) ? dom.editTransactionToWalletId.value : "",
    amount,
    date: dom.editWalletTransactionDate.value || todayString(),
    note: dom.editWalletTransactionNote.value.trim(),
    affectsBudget: type === "topup" || (type === "adjustment" && dom.editWalletTransactionAffectsBudget.checked)
  };
}

export function getBudgetFromForm() {
  const amount = Number(dom.budgetAmount.value);
  const walletIds = [...dom.budgetWalletChecklist.querySelectorAll("input[type='checkbox']:checked")]
    .map((input) => input.value);

  if (!dom.budgetName.value.trim()) {
    throw new Error("請輸入預算名稱");
  }

  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error("請輸入正確預算金額");
  }

  if (!dom.budgetStartDate.value || !dom.budgetEndDate.value) {
    throw new Error("請選擇預算日期區間");
  }

  if (dom.budgetStartDate.value > dom.budgetEndDate.value) {
    throw new Error("結束日期不能早於開始日期");
  }

  if (!walletIds.length) {
    throw new Error("請至少選擇一個錢包");
  }

  return {
    name: dom.budgetName.value.trim(),
    amount,
    startDate: dom.budgetStartDate.value,
    endDate: dom.budgetEndDate.value,
    walletIds
  };
}

export function setSignedInView(user) {
  dom.loginBtn.classList.add("hidden");
  dom.logoutBtn.classList.remove("hidden");
  dom.appArea.classList.remove("hidden");
  document.body.classList.add("is-signed-in");
  dom.userInfo.textContent = `目前登入：${user.email}`;
}

export function setSignedOutView() {
  dom.loginBtn.classList.remove("hidden");
  dom.logoutBtn.classList.add("hidden");
  dom.appArea.classList.add("hidden");
  document.body.classList.remove("is-signed-in");
  dom.userInfo.textContent = "請先使用 Google 登入";
  renderExpenses([]);
  renderStats({
    total: 0,
    categories: [],
    topCategory: null,
    categoryCount: 0
  });
  renderWallets([]);
  renderWalletOptions([]);
  renderWalletTransactionDateFilter([], "");
  renderWalletTransactions([], []);
  setWalletStatus("");
  renderBudgets([]);
  renderExpenseDateFilter([], "");
  setBudgetStatus("");
}

export function setActiveView(view) {
  const activeView = dom.appViews.some((item) => item.dataset.view === view) ? view : "entry";

  dom.appViews.forEach((item) => {
    item.classList.toggle("active-view", item.dataset.view === activeView);
  });

  dom.bottomNavButtons.forEach((button) => {
    const bottomView = ["entry", "wallet", "budget", "records"].includes(activeView) ? activeView : "more";
    const isActive = button.dataset.targetView === (button.closest(".bottom-nav") ? bottomView : activeView);
    button.classList.toggle("active", isActive);
    button.setAttribute("aria-pressed", String(isActive));
  });

  return activeView;
}

export function resetAddForm() {
  dom.expenseForm.reset();
  dom.date.value = todayString();
}

export function resetWalletForm() {
  dom.walletForm.reset();
  dom.walletInitialBalance.value = 0;
}

export function setWalletBusy(isBusy, label = "新增錢包") {
  dom.walletSubmitBtn.disabled = isBusy;
  dom.createDefaultWalletsBtn.disabled = isBusy;
  dom.walletSubmitBtn.textContent = isBusy ? "新增中..." : label;
}

export function setWalletStatus(message, type = "") {
  dom.walletStatus.textContent = message;
  dom.walletStatus.className = `status-message ${type}`.trim();
  dom.walletStatus.classList.toggle("hidden", !message);
}

export function resetWalletTransactionForm() {
  const type = dom.walletTransactionType.value;
  dom.walletTransactionForm.reset();
  dom.walletTransactionType.value = type;
  dom.walletTransactionDate.value = todayString();
  dom.walletTransactionAffectsBudget.checked = false;
  updateWalletTransactionMode();
}

export function resetBudgetForm() {
  dom.budgetForm.reset();
  dom.budgetId.value = "";
  dom.budgetStartDate.value = todayString();
  dom.budgetEndDate.value = todayString();
  dom.budgetWalletChecklist
    .querySelectorAll("input[type='checkbox']")
    .forEach((input) => {
      input.checked = false;
    });
  dom.budgetSubmitBtn.textContent = "新增預算";
  dom.cancelBudgetEditBtn.classList.add("hidden");
}

export function setBudgetStatus(message, type = "") {
  dom.budgetStatus.textContent = message;
  dom.budgetStatus.className = `status-message ${type}`.trim();
  dom.budgetStatus.classList.toggle("hidden", !message);
}

export function updateWalletTransactionMode() {
  const type = dom.walletTransactionType.value;
  const needsTarget = ["transfer", "topup"].includes(type);
  const isAdjustment = type === "adjustment";

  dom.toWalletField.classList.toggle("hidden", !needsTarget);
  dom.transactionToWalletId.required = needsTarget;
  dom.toWalletField.querySelector("span").textContent = type === "topup" ? "儲值到共享錢包" : "目標錢包";
  dom.walletTransactionBudgetField.classList.toggle("hidden", !isAdjustment);
  dom.walletTransactionAmountLabel.textContent = isAdjustment ? "調整後餘額" : "金額";
  dom.walletTransactionAmount.min = isAdjustment ? "0" : "1";
}

export function updateManualWalletTransactionMode() {
  const type = dom.editWalletTransactionType.value;
  const needsTarget = ["transfer", "topup"].includes(type);
  const isAdjustment = type === "adjustment";

  dom.editToWalletField.classList.toggle("hidden", !needsTarget);
  dom.editTransactionToWalletId.required = needsTarget;
  dom.editToWalletField.querySelector("span").textContent = type === "topup" ? "儲值到共享錢包" : "目標錢包";
  dom.editWalletTransactionBudgetField.classList.toggle("hidden", !isAdjustment);
  dom.editWalletTransactionAmountLabel.textContent = isAdjustment ? "調整後餘額" : "金額";
  dom.editWalletTransactionAmount.min = isAdjustment ? "0" : "1";
}

export function renderStats(stats) {
  dom.monthlyTotal.textContent = formatCurrency(stats.total);
  dom.topWalletTotal.textContent = stats.topCategory
    ? `${stats.topCategory.name} ${formatCurrency(stats.topCategory.amount)}`
    : "無";
  dom.walletCountTotal.textContent = `${stats.categoryCount || 0}`;
  dom.chartEmpty.classList.toggle("hidden", stats.categories.length > 0);

  drawPieChart(dom.categoryChart, stats.categories);
  renderCategoryStats(stats.categories);
}

export function renderStatsWalletOptions(wallets) {
  const activeWallets = wallets.filter((wallet) => !wallet.archived);
  const currentValue = dom.statsWalletFilter.value;

  dom.statsWalletFilter.replaceChildren();

  const allOption = document.createElement("option");
  allOption.value = "";
  allOption.textContent = "全部錢包";
  dom.statsWalletFilter.append(allOption);

  activeWallets.forEach((wallet) => {
    const option = document.createElement("option");
    option.value = wallet.id;
    option.textContent = wallet.name;
    dom.statsWalletFilter.append(option);
  });

  if (activeWallets.some((wallet) => wallet.id === currentValue)) {
    dom.statsWalletFilter.value = currentValue;
  }
}

export function renderExpenseDateFilter(dates, preferredDate) {
  const currentValue = preferredDate || dom.expenseDateFilter.value;

  if (!dates.length) {
    dom.expenseDateFilter.value = "";
    dom.expenseDateFilter.disabled = true;
    return "";
  }

  const selectedDate = dates.includes(currentValue) ? currentValue : dates[0];
  dom.expenseDateFilter.value = selectedDate;
  dom.expenseDateFilter.disabled = false;

  return selectedDate;
}

export function renderBudgetWalletOptions(wallets) {
  const selected = new Set(
    [...dom.budgetWalletChecklist.querySelectorAll("input[type='checkbox']:checked")]
      .map((input) => input.value)
  );
  const activeWallets = wallets.filter((wallet) => !wallet.archived);

  dom.budgetWalletChecklist.replaceChildren();

  if (!activeWallets.length) {
    const empty = document.createElement("p");
    empty.className = "empty-state compact-empty";
    empty.textContent = "請先新增錢包";
    dom.budgetWalletChecklist.append(empty);
    return;
  }

  activeWallets.forEach((wallet) => {
    const option = document.createElement("label");
    option.className = "wallet-check-option";

    const input = document.createElement("input");
    input.type = "checkbox";
    input.value = wallet.id;
    input.checked = selected.has(wallet.id);

    const text = document.createElement("span");
    text.textContent = wallet.isCredit ? wallet.name : `${wallet.name} (${formatCurrency(wallet.balance)})`;

    option.append(input, text);
    dom.budgetWalletChecklist.append(option);
  });
}

export function renderBudgets(budgetSummaries, container = dom.budgetList) {
  container.replaceChildren();

  if (!budgetSummaries.length) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "沒有符合篩選條件的預算";
    container.append(empty);
    return;
  }

  budgetSummaries.forEach((budget) => {
    const item = document.createElement("article");
    item.className = `budget-card ${budget.overAmount > 0 ? "over-budget" : ""}`;

    const heading = document.createElement("div");
    heading.className = "budget-heading";

    const title = document.createElement("strong");
    title.textContent = budget.name;

    const range = document.createElement("span");
    range.className = "muted";
    range.textContent = `${budget.startDate} 到 ${budget.endDate}`;

    const wallets = document.createElement("p");
    wallets.className = "budget-wallets";
    wallets.textContent = budget.walletNames.join("、") || "未選錢包";

    const source = document.createElement("p");
    source.className = "budget-source";
    source.textContent = "支出、刷卡、儲值與計入預算的調整";

    const metrics = document.createElement("div");
    metrics.className = "budget-metrics";
    metrics.append(
      createMetric("預算", formatCurrency(budget.amount)),
      createMetric("期間支出", formatCurrency(budget.spent)),
      createMetric("剩餘", formatCurrency(Math.max(budget.remaining, 0))),
      createMetric("每日可花", formatCurrency(budget.dailyAvailable))
    );

    const over = document.createElement("p");
    over.className = "budget-over";
    if (budget.overAmount > 0) {
      over.textContent = `已超支 ${formatCurrency(budget.overAmount)}`;
    } else if (budget.isExpired) {
      over.textContent = `已結束，剩餘 ${formatCurrency(Math.max(budget.remaining, 0))}`;
    } else {
      over.textContent = `${budget.daysLeft} 天可用`;
    }

    const actions = document.createElement("div");
    actions.className = "budget-actions";

    const edit = document.createElement("button");
    edit.className = "secondary-button compact-button";
    edit.type = "button";
    edit.dataset.action = "edit-budget";
    edit.dataset.id = budget.id;
    edit.textContent = "編輯";

    const archive = document.createElement("button");
    archive.className = "danger-button compact-button";
    archive.type = "button";
    archive.dataset.action = "archive-budget";
    archive.dataset.id = budget.id;
    archive.textContent = "封存";

    actions.append(edit, archive);
    heading.append(title, range);
    item.append(heading, wallets, source, metrics, over, actions);
    container.append(item);
  });
}

export function openBudgetEdit(budget) {
  dom.budgetId.value = budget.id;
  dom.budgetName.value = budget.name || "";
  dom.budgetAmount.value = Number(budget.amount || 0);
  dom.budgetStartDate.value = budget.startDate || todayString();
  dom.budgetEndDate.value = budget.endDate || todayString();

  [...dom.budgetWalletChecklist.querySelectorAll("input[type='checkbox']")].forEach((input) => {
    input.checked = (budget.walletIds || []).includes(input.value);
  });

  dom.budgetSubmitBtn.textContent = "儲存預算";
  dom.cancelBudgetEditBtn.classList.remove("hidden");
}

export function renderWallets(wallets) {
  dom.walletList.replaceChildren();
  dom.createDefaultWalletsBtn.classList.toggle("hidden", wallets.length > 0);

  const visibleWallets = wallets.filter((wallet) => !wallet.archived);

  if (!visibleWallets.length) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "還沒有錢包，先建立預設錢包或新增一個帳戶";
    dom.walletList.append(empty);
    return;
  }

  visibleWallets.forEach((wallet) => {
    const item = document.createElement("article");
    item.className = "wallet-card";

    const body = document.createElement("div");
    const name = document.createElement("strong");
    name.textContent = wallet.name || "未命名錢包";

    const owner = document.createElement("span");
    owner.className = "pill";
    owner.textContent = wallet.owner || "共同";

    const balance = document.createElement("p");
    balance.className = "wallet-balance";
    balance.textContent = formatCurrency(wallet.balance);

    const archiveBtn = document.createElement("button");
    archiveBtn.className = "danger-button compact-button";
    archiveBtn.type = "button";
    archiveBtn.dataset.action = "archive-wallet";
    archiveBtn.dataset.id = wallet.id;
    archiveBtn.textContent = "封存";

    const actions = document.createElement("div");
    actions.className = "wallet-card-actions";

    if (wallet.owner === "共同") {
      const topupBtn = document.createElement("button");
      topupBtn.className = "secondary-button compact-button";
      topupBtn.type = "button";
      topupBtn.dataset.action = "topup-wallet";
      topupBtn.dataset.id = wallet.id;
      topupBtn.textContent = "儲值";
      actions.append(topupBtn);
    }

    actions.append(archiveBtn);
    body.append(name, owner);
    item.append(body, balance, actions);
    dom.walletList.append(item);
  });
}

export function renderWalletOptions(wallets) {
  const activeWallets = wallets.filter((wallet) => !wallet.archived);
  const cashWallets = activeWallets.filter((wallet) => !wallet.isCredit);
  const commonWallets = cashWallets.filter((wallet) => wallet.owner === "共同");
  const selects = [dom.walletId, dom.editWalletId, dom.transactionWalletId];

  selects.forEach((select) => {
    const currentValue = select.value;
    const choices = select === dom.transactionWalletId ? cashWallets
      : select === dom.editWalletId ? wallets.filter((w) => !w.archived || w.id === currentValue) : activeWallets;
    select.replaceChildren();

    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = activeWallets.length ? "請選擇錢包" : "請先新增錢包";
    select.append(placeholder);

    choices.forEach((wallet) => {
      const option = document.createElement("option");
      option.value = wallet.id;
      option.textContent = wallet.isCredit ? wallet.name : `${wallet.name} (${formatCurrency(wallet.balance)})`;
      select.append(option);
    });

    if (choices.some((wallet) => wallet.id === currentValue)) {
      select.value = currentValue;
    }
  });

  renderWalletSelect(dom.transactionToWalletId, dom.walletTransactionType.value === "topup" ? commonWallets : cashWallets);
}

function createMetric(label, value) {
  const item = document.createElement("div");
  const labelNode = document.createElement("span");
  const valueNode = document.createElement("strong");

  labelNode.textContent = label;
  valueNode.textContent = value;
  item.append(labelNode, valueNode);

  return item;
}

export function renderWalletTransactionDateFilter(dates, preferredDate) {
  const currentValue = preferredDate || dom.walletTransactionDateFilter.value;

  if (!dates.length) {
    dom.walletTransactionDateFilter.value = "";
    dom.walletTransactionDateFilter.disabled = true;
    return "";
  }

  const selectedDate = dates.includes(currentValue) ? currentValue : dates[0];
  dom.walletTransactionDateFilter.value = selectedDate;
  dom.walletTransactionDateFilter.disabled = false;

  return selectedDate;
}

export function getWalletTransactionDates(transactions) {
  return [...new Set(
    transactions
      .map((entry) => String(entry.date || ""))
      .filter((date) => /^\d{4}-\d{2}-\d{2}$/.test(date))
  )].sort((a, b) => b.localeCompare(a));
}

export function renderWalletTransactions(transactions, wallets, options = {}) {
  const filter = options.filter || "all";
  const date = options.date || "";
  const limit = options.limit || 20;
  const filteredTransactions = transactions
    .filter((entry) => !date || entry.date === date)
    .filter((entry) => isWalletTransactionVisible(entry, filter));
  const visibleTransactions = filteredTransactions.slice(0, limit);

  dom.walletTransactionList.replaceChildren();
  dom.showMoreWalletTransactionsBtn.classList.toggle("hidden", filteredTransactions.length <= limit);
  dom.showMoreWalletTransactionsBtn.textContent = `顯示更多流水（還有 ${Math.max(filteredTransactions.length - limit, 0)} 筆）`;

  if (!filteredTransactions.length) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = getWalletTransactionEmptyText(filter, date);
    dom.walletTransactionList.append(empty);
    return;
  }

  visibleTransactions.forEach((entry) => {
    const item = document.createElement("article");
    item.className = "wallet-transaction-item";

    const title = document.createElement("strong");
    title.textContent = getTransactionTitle(entry, wallets);

    const meta = document.createElement("span");
    meta.className = "muted";
    meta.textContent = `${entry.date || "未填日期"} · ${entry.note || "無備註"}`;

    const amount = document.createElement("span");
    const isOutflow = entry.type === "expense"
      || entry.type === "transfer"
      || entry.type === "topup"
      || entry.type === "creditCardPayment"
      || entry.type === "budgetDeduction"
      || entry.amount < 0;
    amount.className = isOutflow ? "wallet-outflow" : "wallet-inflow";
    amount.textContent = `${isOutflow ? "-" : ""}${formatCurrency(Math.abs(entry.amount || 0))}`;

    item.append(title, meta, amount);

    if (entry.type === "adjustment") {
      const budgetNote = document.createElement("span");
      budgetNote.className = "transaction-edit-note";
      budgetNote.textContent = getAdjustmentBudgetNote(entry);
      item.append(budgetNote);
    }

    if (isEditableWalletTransaction(entry)) {
      const actions = document.createElement("div");
      actions.className = "wallet-transaction-actions";

      const edit = document.createElement("button");
      edit.className = "secondary-button compact-button";
      edit.type = "button";
      edit.dataset.action = "edit-wallet-transaction";
      edit.dataset.id = entry.id;
      edit.textContent = "編輯";

      actions.append(edit);

      if (isDeletableWalletTransaction(entry)) {
        const remove = document.createElement("button");
        remove.className = "danger-button compact-button";
        remove.type = "button";
        remove.dataset.action = "delete-wallet-transaction";
        remove.dataset.id = entry.id;
        remove.textContent = "刪除";
        actions.append(remove);
      }

      item.append(actions);
    } else {
      const note = document.createElement("span");
      note.className = "transaction-edit-note";
      note.textContent = getWalletTransactionEditNote(entry);
      item.append(note);
    }

    dom.walletTransactionList.append(item);
  });
}

export function openManualWalletTransactionDialog(entry, wallets) {
  renderManualWalletTransactionWalletOptions(wallets, entry);

  dom.editWalletTransactionId.value = entry.id;
  dom.editWalletTransactionType.value = entry.type;
  configureManualWalletTransactionTypeOptions(entry.type);
  dom.editTransactionWalletId.value = entry.walletId || "";
  dom.editTransactionToWalletId.value = entry.toWalletId || "";
  dom.editWalletTransactionAmount.value = entry.type === "adjustment"
    ? Number(entry.targetBalance || 0)
    : Number(entry.amount || 0);
  dom.editWalletTransactionDate.value = entry.date || todayString();
  dom.editWalletTransactionNote.value = entry.note || "";
  dom.editWalletTransactionAffectsBudget.checked = entry.affectsBudget === true;
  updateManualWalletTransactionMode();

  if (typeof dom.walletTransactionEditDialog.showModal === "function") {
    dom.walletTransactionEditDialog.showModal();
  } else {
    dom.walletTransactionEditDialog.setAttribute("open", "");
  }
}

function configureManualWalletTransactionTypeOptions(type) {
  [...dom.editWalletTransactionType.options].forEach((option) => {
    if (type === "adjustment") {
      option.disabled = option.value !== "adjustment";
    } else if (type === "topup") {
      option.disabled = option.value !== "topup";
    } else {
      option.disabled = option.value === "adjustment" || option.value === "topup";
    }
  });
}

export function closeManualWalletTransactionDialog() {
  if (typeof dom.walletTransactionEditDialog.close === "function") {
    dom.walletTransactionEditDialog.close();
  } else {
    dom.walletTransactionEditDialog.removeAttribute("open");
  }
}

function renderManualWalletTransactionWalletOptions(wallets, entry) {
  const walletIds = new Set([entry.walletId, entry.toWalletId].filter(Boolean));
  const selectableWallets = wallets.filter((wallet) => !wallet.archived || walletIds.has(wallet.id));
  const selectableCommonWallets = selectableWallets.filter((wallet) => wallet.owner === "共同" || walletIds.has(wallet.id));
  const selects = [dom.editTransactionWalletId, dom.editTransactionToWalletId];

  selects.forEach((select) => {
    const options = select === dom.editTransactionToWalletId && entry.type === "topup"
      ? selectableCommonWallets
      : selectableWallets;

    select.replaceChildren();

    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = "請選擇錢包";
    select.append(placeholder);

    options.forEach((wallet) => {
      const option = document.createElement("option");
      option.value = wallet.id;
      option.textContent = wallet.archived ? `${wallet.name}（已封存）` : wallet.name;
      select.append(option);
    });
  });
}

function isEditableWalletTransaction(entry) {
  return !entry.expenseId
    && !entry.budgetId
    && ["income", "transfer", "topup", "adjustment"].includes(entry.type);
}

function isDeletableWalletTransaction(entry) {
  return ["income", "transfer", "topup"].includes(entry.type) && !entry.expenseId && !entry.budgetId;
}

function isWalletTransactionVisible(entry, filter) {
  if (filter === "all") {
    return true;
  }

  if (filter === "editable") {
    return isEditableWalletTransaction(entry);
  }

  return entry.type === filter;
}

function getWalletTransactionEditNote(entry) {
  if (entry.type === "creditCardPayment") return "由信用卡還款紀錄控制";
  if (entry.type === "expense" || entry.expenseId) {
    return "由支出紀錄控制";
  }

  if (entry.type === "adjustment") {
    return getAdjustmentBudgetNote(entry);
  }

  if (entry.type === "budgetDeduction" || entry.budgetId) {
    return "預算相關流水不可直接修改";
  }

  return "此流水不可直接修改";
}

function getAdjustmentBudgetNote(entry) {
  return entry.affectsBudget === true ? "計入預算" : "不計入預算";
}

function getWalletTransactionEmptyText(filter, date) {
  if (!date) {
    return "尚無錢包流水";
  }

  if (filter === "editable") {
    return "這個日期沒有可編輯的收入、轉帳、儲值或調整";
  }

  return "這個日期沒有錢包流水";
}

function getTransactionTitle(entry, wallets) {
  const walletName = getWalletName(wallets, entry.walletId);
  if (entry.type === "creditCardPayment") return `${walletName} 信用卡還款`;
  const toWalletName = getWalletName(wallets, entry.toWalletId);

  if (entry.type === "income") {
    return `收入到 ${walletName}`;
  }

  if (entry.type === "transfer") {
    return `${walletName} 轉到 ${toWalletName}`;
  }

  if (entry.type === "topup") {
    return `${walletName} 儲值到 ${toWalletName}`;
  }

  if (entry.type === "adjustment") {
    return `調整 ${walletName}`;
  }

  if (entry.type === "expense") {
    return `${walletName} 支出`;
  }

  if (entry.type === "budgetDeduction") {
    return `${walletName} 預算扣款`;
  }

  return walletName;
}

export function renderCategoryStats(categories) {
  dom.categoryStats.replaceChildren();

  if (!categories.length) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "尚無分類資料";
    dom.categoryStats.append(empty);
    return;
  }

  categories.forEach((category, index) => {
    const row = document.createElement("div");
    row.className = "category-row";

    const dot = document.createElement("span");
    dot.className = "category-dot";
    dot.style.backgroundColor = chartColors[index % chartColors.length];

    const name = document.createElement("span");
    name.className = "category-name";
    name.textContent = category.name;

    const amount = document.createElement("span");
    amount.className = "category-amount";
    amount.textContent = `${formatCurrency(category.amount)} · ${Math.round(category.percent * 100)}%`;

    row.append(dot, name, amount);
    dom.categoryStats.append(row);
  });
}

export function renderExpenses(expenses, wallets = []) {
  dom.expenseList.replaceChildren();
  dom.recordCount.textContent = `${expenses.length} 筆`;

  if (!expenses.length) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "這個日期還沒有支出紀錄";
    dom.expenseList.append(empty);
    return;
  }

  expenses.forEach((expense) => {
    dom.expenseList.append(createExpenseItem(expense, wallets));
  });
}

function createExpenseItem(expense, wallets) {
  const item = document.createElement("article");
  item.className = "expense-item";

  const main = document.createElement("div");
  main.className = "expense-main";

  const topline = document.createElement("div");
  topline.className = "expense-topline";

  const amount = document.createElement("span");
  amount.className = "expense-amount";
  amount.textContent = formatCurrency(expense.amount);

  const date = document.createElement("span");
  date.className = "expense-date";
  date.textContent = expense.date || "未填日期";

  const meta = document.createElement("div");
  meta.className = "expense-meta";

  const category = document.createElement("span");
  category.className = "pill";
  category.textContent = expense.category || "其他";

  const payer = document.createElement("span");
  payer.className = "pill";
  payer.textContent = normalizePayer(expense.payer) || "未填付款人";

  const wallet = document.createElement("span");
  wallet.className = "pill";
  wallet.textContent = getWalletName(wallets, expense.walletId);

  const note = document.createElement("p");
  note.className = "expense-note";
  note.textContent = expense.note || "無備註";

  topline.append(amount, date);
  meta.append(category, payer, wallet);
  main.append(topline, meta, note);

  const actions = document.createElement("div");
  actions.className = "expense-actions";

  const editBtn = document.createElement("button");
  editBtn.className = "icon-button";
  editBtn.type = "button";
  editBtn.title = "編輯";
  editBtn.setAttribute("aria-label", "編輯支出");
  editBtn.dataset.action = "edit";
  editBtn.dataset.id = expense.id;
  editBtn.textContent = "✎";

  const deleteBtn = document.createElement("button");
  deleteBtn.className = "danger-button";
  deleteBtn.type = "button";
  deleteBtn.title = "刪除";
  deleteBtn.setAttribute("aria-label", "刪除支出");
  deleteBtn.dataset.action = "delete";
  deleteBtn.dataset.id = expense.id;
  deleteBtn.textContent = "刪除";

  actions.append(editBtn, deleteBtn);
  item.append(main, actions);

  return item;
}

export function openEditDialog(expense, accounts = []) {
  dom.editId.value = expense.id;
  dom.editDate.value = expense.date || todayString();
  dom.editAmount.value = Number(expense.amount || 0);
  dom.editCategory.value = expense.category || "其他";
  dom.editPayer.value = normalizePayer(expense.payer) || "龍";
  const account = accounts.find((item) => item.id === expense.walletId);
  if (account && ![...dom.editWalletId.options].some((option) => option.value === account.id)) {
    dom.editWalletId.add(new Option(`${account.name}（已封存）`, account.id));
  }
  dom.editWalletId.value = expense.walletId || "";
  dom.editNote.value = expense.note || "";

  if (typeof dom.editDialog.showModal === "function") {
    dom.editDialog.showModal();
  } else {
    dom.editDialog.setAttribute("open", "");
  }
}

export function closeEditDialog() {
  if (typeof dom.editDialog.close === "function") {
    dom.editDialog.close();
  } else {
    dom.editDialog.removeAttribute("open");
  }
}

export function applyTheme(mode) {
  const activeMode = modes[mode] ? mode : "capybara";
  const modeConfig = modes[activeMode];

  document.documentElement.dataset.mode = activeMode;
  document.documentElement.dataset.theme = activeMode;
  dom.themeToggle.textContent = modeConfig.button;
  dom.themeToggle.setAttribute("aria-label", modeConfig.button);
  dom.themeToggle.title = modeConfig.button;
  dom.themeBadge.textContent = modeConfig.label;
  dom.themeTitle.textContent = modeConfig.title;
  dom.themeDescription.textContent = modeConfig.description;
  dom.modeIllustration.onerror = () => {
    console.error(`主題圖片載入失敗：${modeConfig.image}`);
  };
  dom.modeIllustration.dataset.modeImage = activeMode;
  dom.modeIllustration.src = modeConfig.image;
  dom.modeIllustration.alt = modeConfig.alt;
}

export function getNextTheme(mode) {
  return modes[mode]?.next || "dragon";
}

function getWalletName(wallets, walletId) {
  if (!walletId) {
    return "未連動錢包";
  }

  return wallets.find((wallet) => wallet.id === walletId)?.name || "已封存錢包";
}

function renderWalletSelect(select, wallets) {
  const currentValue = select.value;

  select.replaceChildren();

  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.textContent = wallets.length ? "請選擇錢包" : "請先新增錢包";
  select.append(placeholder);

  wallets.forEach((wallet) => {
    const option = document.createElement("option");
    option.value = wallet.id;
    option.textContent = `${wallet.name} (${formatCurrency(wallet.balance)})`;
    select.append(option);
  });

  if (wallets.some((wallet) => wallet.id === currentValue)) {
    select.value = currentValue;
  }
}
