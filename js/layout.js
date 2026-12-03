import { views, primaryViews, transactionViews } from "./navigation.js";

function button(text, onClick) {
  const node = document.createElement("button");
  node.type = "button";
  node.className = "secondary-button compact-button";
  node.textContent = text;
  if (onClick) node.addEventListener("click", onClick);
  return node;
}
export function formDialog(form, title, id) {
  const dialog = document.createElement("dialog");
  dialog.id = id;
  dialog.className = "edit-dialog";
  dialog.setAttribute("aria-labelledby", `${id}Title`);
  const heading = document.createElement("div");
  heading.className = "section-heading full-width";
  const label = document.createElement("h2"); label.id = `${id}Title`; label.textContent = title;
  const close = button("×", () => dialog.close()); close.dataset.closeDialog = "";
  close.className = "icon-button"; close.title = "關閉"; close.setAttribute("aria-label", "關閉視窗");
  heading.append(label, close);
  form.classList.remove("wallet-form"); form.classList.add("dialog-card");
  form.prepend(heading);
  dialog.append(form);
  document.body.append(dialog);
  dialog.addEventListener("cancel", (event) => { if (form.dataset.busy === "true") event.preventDefault(); });
  return dialog;
}

export function setupLayout(dom) {
  const area = dom.appArea;
  const makePage = (id, content) => {
    const page = document.createElement("section");
    page.className = "panel app-view feature-page";
    page.dataset.view = id;
    if (content) page.append(content);
    area.append(page);
    return page;
  };
  const walletPage = area.querySelector('[data-view="wallet"]');
  walletPage.querySelector("h2").textContent = views.wallet;
  const walletDialog = formDialog(dom.walletForm, "新增錢包", "walletDialog");
  walletPage.querySelector(".section-heading").append(button("新增錢包", () => {
    dom.walletForm.reset(); walletDialog.showModal();
  }));
  const budgetSection = dom.budgetList.closest(".budget-section");
  const budgetPage = makePage("budget", budgetSection);
  const budgetDialog = formDialog(dom.budgetForm, "預算設定", "budgetDialog");
  const newBudget = button("新增預算"); newBudget.id = "newBudgetBtn";
  budgetSection.querySelector(".section-heading").append(newBudget);
  const filters = document.createElement("div"); filters.className = "page-filters";
  filters.innerHTML = '<label>月份<input id="budgetMonthFilter" type="month" required></label><label class="check-row"><input id="budgetShowEnded" type="checkbox"><span>顯示已結束</span></label>';
  dom.budgetList.before(filters);
  const upcoming = document.createElement("details"); upcoming.id = "upcomingBudgets";
  upcoming.innerHTML = '<summary>即將開始</summary><div id="upcomingBudgetList" class="budget-list"></div>';
  dom.budgetList.after(upcoming);
  makePage("ledger", dom.walletTransactionList.closest(".wallet-transaction-panel"));
  makePage("credit", document.getElementById("creditCardSection"));
  for (const id of transactionViews) {
    const page = makePage(id);
    const heading = document.createElement("h2"); heading.textContent = views[id];
    page.append(heading);
  }
  dom.walletTransactionType.closest("label").classList.add("hidden");
  area.querySelector('[data-view="income"]').append(dom.walletTransactionForm);
  area.querySelector('[data-view="stats"] h2').textContent = views.stats;
  area.querySelector('[data-view="entry"] h2').textContent = views.entry;
  const more = makePage("more");
  const title = document.createElement("h2"); title.textContent = "更多"; more.append(title);
  const menu = document.createElement("nav"); menu.className = "feature-menu"; menu.setAttribute("aria-label", "更多功能"); more.append(menu);
  const sidebar = document.createElement("nav"); sidebar.className = "side-nav"; sidebar.setAttribute("aria-label", "全部功能"); area.prepend(sidebar);
  const bottom = area.querySelector(".bottom-nav"); bottom.replaceChildren();
  const navButton = (id, label = views[id]) => {
    const node = button(label); node.dataset.targetView = id; return node;
  };
  for (const id of Object.keys(views)) {
    if (id !== "more") sidebar.append(navButton(id));
    if (!primaryViews.includes(id)) {
      menu.append(navButton(id));
      const back = navButton("more", "返回更多"); back.classList.add("mobile-back");
      area.querySelector(`[data-view="${id}"]`).prepend(back);
    }
  }
  const shortNames = { entry: "記一筆", wallet: "錢包", budget: "預算", records: "紀錄", more: "更多" };
  for (const id of primaryViews) { const node = navButton(id, shortNames[id]); node.className = "bottom-nav-button"; bottom.append(node); }
  dom.appViews = [...area.querySelectorAll("[data-view]")];
  dom.bottomNavButtons = [...area.querySelectorAll("[data-target-view]")];
  return { walletDialog, budgetDialog, budgetPage };
}

// Lock a form before asynchronous submit handlers run, then release it explicitly.
export function installFormLocks() {
  const unlock = (form) => {
    if (form.dataset.busy !== "true") return;
    form.dataset.busy = "false";
    form.querySelectorAll("button[data-was-disabled]").forEach((button) => {
      button.disabled = button.dataset.wasDisabled === "true";
      delete button.dataset.wasDisabled;
    });
  };
  document.addEventListener("submit", (event) => {
    const form = event.target;
    if (form.matches("[data-card-form], [data-bill-form], [data-payment-form]")) return;
    if (form.dataset.busy === "true") { event.preventDefault(); event.stopImmediatePropagation(); return; }
    form.dataset.busy = "true";
    form.querySelectorAll("button").forEach((button) => {
      button.dataset.wasDisabled = String(button.disabled); button.disabled = true;
    });
  }, true);
  return unlock;
}
