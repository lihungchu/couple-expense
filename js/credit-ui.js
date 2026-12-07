import { subscribeCreditData, saveCreditCard, saveCreditPayment, summarizeCreditBill, summarizeCreditCard } from "./credit-cards.js";
import { formatCurrency, todayString } from "./ui.js";
import { formDialog } from "./layout.js";

export function createCreditUI(root, onCardsChanged = () => {}) {
  root.innerHTML = `
    <div class="section-heading"><h2>信用卡</h2></div>
    <p class="status-message hidden" data-credit-status role="status"></p>
    <label>信用卡<select data-credit-card></select></label>
    <div class="budget-actions"><button type="button" class="secondary-button compact-button" data-card-edit>編輯信用卡</button><button type="button" class="danger-button compact-button" data-card-archive>封存信用卡</button></div>
    <details data-card-details><summary>新增信用卡</summary><form data-card-form class="expense-form wallet-form">
      <label>名稱<input name="name" maxlength="40" required></label>
      <label>持有人<select name="owner"><option>龍</option><option>卡皮巴拉</option><option>共同</option></select></label>
      <label>期初未繳金額<input name="openingBalance" type="number" min="0" step="1" value="0" inputmode="numeric" required></label>
      <button class="primary-button" type="submit">儲存信用卡</button><button class="secondary-button" type="button" data-card-cancel>取消</button>
    </form></details>
    <label>帳單月份<select data-credit-bill></select></label>
    <div data-bill-summary class="status-message"></div>
    <details data-payment-details><summary>新增還款</summary><form data-payment-form class="expense-form wallet-form">
      <label>日期<input name="date" type="date" required></label>
      <label>還款金額<input name="amount" type="number" min="1" step="1" inputmode="numeric" required></label>
      <input name="affectsWallet" type="checkbox" checked hidden>
      <label data-payment-wallet-field>付款錢包<select name="walletId" required></select></label>
      <label>備註<input name="note" maxlength="80"></label>
      <button class="primary-button" type="submit">儲存還款</button><button class="secondary-button" type="button" data-payment-cancel>取消</button>
    </form></details>
    <div data-payment-list class="wallet-transaction-list"></div>`;
  const el = (name) => root.querySelector(`[data-${name}]`);
  const cardSelect = el("credit-card"), billSelect = el("credit-bill");
  const cardForm = el("card-form"), paymentForm = el("payment-form");
  const cardList = document.createElement("div"); cardList.className = "credit-card-list";
  const detail = document.createElement("div"); detail.className = "credit-detail hidden";
  let selectedCard = "";
  const command = (label, handler) => {
    const button = document.createElement("button"); button.type = "button"; button.className = "secondary-button compact-button"; button.textContent = label; button.onclick = handler; return button;
  };
  const openForm = (name, title) => {
    el(`${name}-details`).querySelector("h2").textContent = title;
    el(`${name}-details`).showModal();
  };
  const addCard = command("新增信用卡", () => { resetForms(); openForm("card", "新增信用卡"); });
  root.querySelector(".section-heading").append(addCard);
  cardSelect.closest("label").classList.add("hidden");
  cardSelect.closest("label").after(cardList, detail);
  const back = command("返回信用卡清單", () => { selectedCard = ""; resetForms(); render(); });
  const detailTitle = document.createElement("h3");
  const cardSummary = document.createElement("p"); cardSummary.className = "status-message"; cardSummary.dataset.cardSummary = "";
  const history = document.createElement("details");
  const historyTitle = document.createElement("summary"); historyTitle.textContent = "舊帳單與還款歷史";
  const historyPayments = document.createElement("div");
  history.append(historyTitle, billSelect.closest("label"), el("bill-summary"), historyPayments);
  detail.append(back, detailTitle, el("card-edit").parentElement, cardSummary);
  const addPayment = command("新增還款", () => { resetForms(); render(); openForm("payment", "新增還款"); });
  detail.append(addPayment, el("payment-list"), history);
  for (const [name, form] of [["card", cardForm], ["payment", paymentForm]]) {
    const old = el(`${name}-details`);
    const dialog = formDialog(form, "", `credit-${name}-dialog`);
    dialog.dataset[`${name}Details`] = "";
    old.replaceWith(dialog);
    dialog.addEventListener("cancel", (event) => { if (busy) event.preventDefault(); });
    const error = document.createElement("p"); error.className = "status-message error full-width hidden"; error.dataset.formError = ""; error.setAttribute("role", "alert"); form.prepend(error);
  }
  let cards = [], bills = [], payments = [], wallets = [], expenses = [], unsubscribers = [];
  let editingCard = "", editingPayment = "", busy = false, generation = 0;
  const field = (form, name) => form.elements.namedItem(name);
  function status(message = "") {
    el("credit-status").textContent = message;
    el("credit-status").classList.toggle("hidden", !message);
  }
  async function action(work) {
    if (busy) return;
    busy = true;
    root.querySelectorAll("form").forEach((form) => { form.dataset.busy = "true"; });
    const session = generation;
    root.querySelectorAll("button").forEach((b) => b.disabled = true);
    try { await work(); if (session === generation) status("已儲存"); }
    catch (error) { if (session === generation) {
      const message = error.code === "permission-denied" ? "無法讀寫信用卡資料，請發布新版 Firestore 規則後重新登入。" : error.message;
      status(message);
      const errorBox = root.querySelector("dialog[open] [data-form-error]");
      if (errorBox) { errorBox.textContent = message; errorBox.classList.remove("hidden"); }
    } }
    finally { busy = false; render(); }
  }
  function options(select, entries, placeholder) {
    const selected = select.value;
    select.replaceChildren(new Option(placeholder, ""));
    entries.forEach(([id, name]) => select.add(new Option(name, id)));
    select.value = entries.some(([id]) => id === selected) ? selected : entries[0]?.[0] || "";
  }
  function resetForms() {
    editingCard = editingPayment = "";
    [cardForm, paymentForm].forEach((form) => form.reset());
    field(paymentForm, "date").value = "";
    ["card", "payment"].forEach((name) => { el(`${name}-details`).close(); });
    root.querySelectorAll("[data-form-error]").forEach((box) => { box.textContent = ""; box.classList.add("hidden"); });
    updateWalletField();
  }
  function updateWalletField() {
    const linked = field(paymentForm, "affectsWallet").checked;
    el("payment-wallet-field").classList.toggle("hidden", !linked);
    field(paymentForm, "walletId").required = linked;
    field(paymentForm, "walletId").disabled = !linked;
  }
  function render() {
    options(cardSelect, cards.map((c) => [c.id, `${c.name} · ${c.owner}${c.archived ? "（已封存）" : ""}`]), "尚無信用卡");
    if (selectedCard) cardSelect.value = selectedCard;
    const card = cards.find((c) => c.id === cardSelect.value);
    cardList.classList.toggle("hidden", Boolean(selectedCard && card));
    detail.classList.toggle("hidden", !selectedCard || !card);
    detailTitle.textContent = card ? `${card.name} · ${card.owner}${card.archived ? "（已封存）" : ""}` : "";
    if (card) {
      const summary = summarizeCreditCard(card, expenses, payments);
      cardSummary.textContent = `期初未繳 ${formatCurrency(card.openingBalance || 0)} · 刷卡 ${formatCurrency(summary.spent)} · 已還 ${formatCurrency(summary.paid)} · ${summary.remaining < 0 ? "溢繳" : "目前未繳"} ${formatCurrency(Math.abs(summary.remaining))}`;
    }
    cardList.replaceChildren();
    if (!cards.length) cardList.textContent = "尚無信用卡";
    cards.forEach((item) => {
      const remaining = summarizeCreditCard(item, expenses, payments).remaining;
      const cardButton = command(`${item.name} · ${item.owner} · ${remaining < 0 ? "溢繳" : "未繳"} ${formatCurrency(Math.abs(remaining))}${item.archived ? "（已封存）" : ""}`, () => { selectedCard = item.id; cardSelect.value = item.id; resetForms(); render(); });
      cardButton.classList.add("credit-card-link"); cardList.append(cardButton);
    });
    const cardBills = bills.filter((b) => b.cardId === card?.id).sort((a, b) => b.month.localeCompare(a.month));
    options(billSelect, cardBills.map((b) => [b.id, b.month]), "尚無帳單");
    const bill = cardBills.find((b) => b.id === billSelect.value);
    root.querySelectorAll("button").forEach((b) => b.disabled = busy);
    el("card-edit").disabled = busy || !card;
    el("card-archive").disabled = busy || !card || card.archived;
    addPayment.disabled = busy || !card;
    billSelect.disabled = busy || !bill;
    root.querySelectorAll("form").forEach((form) => { form.dataset.busy = String(busy); });
    if (bill) {
      const summary = summarizeCreditBill(bill, payments, todayString());
      el("bill-summary").textContent = `${summary.status} · 應繳 ${formatCurrency(bill.amount)} · 已繳 ${formatCurrency(summary.paid)} · ${summary.remaining < 0 ? "溢繳" : "剩餘未繳"} ${formatCurrency(Math.abs(summary.remaining))} · 截止 ${bill.dueDate}${bill.note ? ` · ${bill.note}` : ""}`;
    } else el("bill-summary").textContent = "尚無帳單";
    historyPayments.replaceChildren();
    payments.filter((p) => p.billId && p.billId === bill?.id).sort((a, b) => b.date.localeCompare(a.date)).forEach((p) => {
      const row = document.createElement("p"); row.textContent = `${p.date} · 還款 ${formatCurrency(p.amount)} · ${wallets.find((w) => w.id === p.walletId)?.name || "只記錄還款"}${p.note ? ` · ${p.note}` : ""}`; historyPayments.append(row);
    });
    const old = payments.find((p) => p.id === editingPayment);
    options(field(paymentForm, "walletId"), wallets.filter((w) => !w.archived || (old?.affectsWallet && old.walletId === w.id)).map((w) => [w.id, `${w.name}${w.archived ? "（已封存）" : ""}`]), "請選擇付款錢包");
    el("payment-list").replaceChildren();
    const visible = payments.filter((p) => !p.billId && p.cardId === card?.id).sort((a, b) => b.date.localeCompare(a.date));
    if (!visible.length) el("payment-list").textContent = "尚無還款紀錄";
    visible.forEach((payment) => {
      const item = document.createElement("article"); item.className = "status-message";
      const text = document.createElement("p"); text.textContent = `${payment.date} · ${formatCurrency(payment.amount)} · ${wallets.find((w) => w.id === payment.walletId)?.name || "付款錢包"}${payment.note ? ` · ${payment.note}` : ""}`;
      const actions = document.createElement("div"); actions.className = "budget-actions";
      for (const [label, handler] of [["編輯", () => editPayment(payment)], ["刪除", () => { if (confirm("刪除這筆還款？已扣錢包的金額會回補。")) action(async () => { await saveCreditPayment(payment.id, "", null, payment.cardId); resetForms(); }); }]]) {
        const button = document.createElement("button"); button.type = "button"; button.className = "secondary-button compact-button"; button.textContent = label; button.disabled = busy; button.onclick = handler; actions.append(button);
      }
      item.append(text, actions); el("payment-list").append(item);
    });
  }
  function editPayment(payment) {
    editingPayment = payment.id;
    render();
    ["date", "amount", "note", "walletId"].forEach((key) => field(paymentForm, key).value = payment[key] || "");
    field(paymentForm, "affectsWallet").checked = payment.affectsWallet;
    updateWalletField(); openForm("payment", "編輯還款");
  }
  cardSelect.onchange = billSelect.onchange = () => { resetForms(); render(); };
  field(paymentForm, "affectsWallet").onchange = updateWalletField;
  ["card", "payment"].forEach((name) => el(`${name}-cancel`).onclick = () => { resetForms(); render(); });
  el("card-edit").onclick = () => {
    const card = cards.find((c) => c.id === cardSelect.value); if (!card) return;
    editingCard = card.id; field(cardForm, "name").value = card.name; field(cardForm, "owner").value = card.owner;
    field(cardForm, "openingBalance").value = card.openingBalance || 0;
    openForm("card", "編輯信用卡");
  };
  el("card-archive").onclick = () => {
    const card = cards.find((c) => c.id === cardSelect.value);
    if (card && confirm("封存這張信用卡？歷史帳單與還款仍會保留。")) action(() => saveCreditCard(card.id, card.name, card.owner, true));
  };
  cardForm.onsubmit = (event) => {
    event.preventDefault(); const data = Object.fromEntries(new FormData(cardForm)); const id = editingCard;
    action(async () => { await saveCreditCard(id, data.name, data.owner, cards.find((c) => c.id === id)?.archived || false, data.openingBalance); resetForms(); });
  };
  paymentForm.onsubmit = (event) => {
    event.preventDefault(); const data = Object.fromEntries(new FormData(paymentForm)); data.affectsWallet = field(paymentForm, "affectsWallet").checked;
    const id = editingPayment, cardId = cardSelect.value;
    action(async () => { await saveCreditPayment(id, "", data, cardId); resetForms(); });
  };
  resetForms(); render();
  return {
    setExpenses(next) { expenses = next; render(); },
    setWallets(next) { wallets = next; render(); },
    start(user) {
      generation++;
      unsubscribers.forEach((unsubscribe) => unsubscribe()); unsubscribers = [];
      selectedCard = "";
      cards = []; bills = []; payments = []; wallets = []; expenses = []; resetForms(); status(); render(); onCardsChanged([]);
      if (!user) return;
      const session = generation;
      for (const name of ["creditCards", "creditCardBills", "creditCardPayments"]) unsubscribers.push(subscribeCreditData(name, (data) => {
        if (session !== generation) return;
        if (name === "creditCards") { cards = data; onCardsChanged(cards); }
        if (name === "creditCardBills") bills = data;
        if (name === "creditCardPayments") payments = data;
        render();
      }, (error) => { if (session === generation) status(error.code === "permission-denied" ? "信用卡資料讀取失敗，請發布新版 Firestore 規則後重新登入。" : error.message); }));
    }
  };
}
