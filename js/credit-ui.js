import { subscribeCreditData, saveCreditCard, saveCreditBill, saveCreditPayment, summarizeCreditBill } from "./credit-cards.js";
import { formatCurrency, todayString } from "./ui.js";
import { formDialog } from "./layout.js";

export function createCreditUI(root) {
  root.innerHTML = `
    <div class="section-heading"><h2>信用卡帳單與還款</h2></div>
    <p class="status-message hidden" data-credit-status role="status"></p>
    <label>信用卡<select data-credit-card></select></label>
    <div class="budget-actions"><button type="button" class="secondary-button compact-button" data-card-edit>編輯信用卡</button><button type="button" class="danger-button compact-button" data-card-archive>封存信用卡</button></div>
    <details data-card-details><summary>新增信用卡</summary><form data-card-form class="expense-form wallet-form">
      <label>名稱<input name="name" maxlength="40" required></label>
      <label>持有人<select name="owner"><option>龍</option><option>卡皮巴拉</option><option>共同</option></select></label>
      <button class="primary-button" type="submit">儲存信用卡</button><button class="secondary-button" type="button" data-card-cancel>取消</button>
    </form></details>
    <label>帳單月份<select data-credit-bill></select></label>
    <div data-bill-summary class="status-message"></div>
    <div class="budget-actions"><button class="secondary-button compact-button" type="button" data-bill-edit>編輯帳單</button></div>
    <details data-bill-details><summary>新增帳單</summary><form data-bill-form class="expense-form wallet-form">
      <label>帳單月份<input name="month" type="month" required></label>
      <label>應繳金額<input name="amount" type="number" min="0" step="1" inputmode="numeric" required></label>
      <label>繳款截止日<input name="dueDate" type="date" required></label>
      <label>備註<input name="note" maxlength="80"></label>
      <button class="primary-button" type="submit">儲存帳單</button><button class="secondary-button" type="button" data-bill-cancel>取消</button>
    </form></details>
    <details data-payment-details><summary>新增還款</summary><form data-payment-form class="expense-form wallet-form">
      <label>日期<input name="date" type="date" required></label>
      <label>還款金額<input name="amount" type="number" min="1" step="1" inputmode="numeric" required></label>
      <label class="check-row full-width"><input name="affectsWallet" type="checkbox"><span>同步扣錢包並計入預算</span></label>
      <label data-payment-wallet-field class="hidden">付款錢包<select name="walletId"></select></label>
      <label>備註<input name="note" maxlength="80"></label>
      <button class="primary-button" type="submit">儲存還款</button><button class="secondary-button" type="button" data-payment-cancel>取消</button>
    </form></details>
    <div data-payment-list class="wallet-transaction-list"></div>`;
  const el = (name) => root.querySelector(`[data-${name}]`);
  const cardSelect = el("credit-card"), billSelect = el("credit-bill");
  const cardForm = el("card-form"), billForm = el("bill-form"), paymentForm = el("payment-form");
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
  detail.append(back, detailTitle, el("card-edit").parentElement, billSelect.closest("label"), el("bill-summary"), el("bill-edit").parentElement);
  const addBill = command("新增帳單", () => { resetForms(); openForm("bill", "新增帳單"); });
  const addPayment = command("新增還款", () => { resetForms(); render(); openForm("payment", "新增還款"); });
  detail.append(addBill, addPayment, el("payment-list"));
  for (const [name, form] of [["card", cardForm], ["bill", billForm], ["payment", paymentForm]]) {
    const old = el(`${name}-details`);
    const dialog = formDialog(form, "", `credit-${name}-dialog`);
    dialog.dataset[`${name}Details`] = "";
    old.replaceWith(dialog);
    dialog.addEventListener("cancel", (event) => { if (busy) event.preventDefault(); });
    const error = document.createElement("p"); error.className = "status-message error full-width hidden"; error.dataset.formError = ""; error.setAttribute("role", "alert"); form.prepend(error);
  }
  let cards = [], bills = [], payments = [], wallets = [], unsubscribers = [];
  let editingCard = "", editingBill = "", editingPayment = "", busy = false, generation = 0;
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
    editingCard = editingBill = editingPayment = "";
    [cardForm, billForm, paymentForm].forEach((form) => form.reset());
    field(billForm, "month").disabled = false;
    field(billForm, "month").value = todayString().slice(0, 7);
    field(paymentForm, "date").value = todayString();
    ["card", "bill", "payment"].forEach((name) => { el(`${name}-details`).close(); });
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
    cardList.replaceChildren();
    if (!cards.length) cardList.textContent = "尚無信用卡";
    cards.forEach((item) => {
      const cardButton = command(`${item.name} · ${item.owner}${item.archived ? "（已封存）" : ""}`, () => { selectedCard = item.id; cardSelect.value = item.id; resetForms(); render(); });
      cardButton.classList.add("credit-card-link"); cardList.append(cardButton);
    });
    const cardBills = bills.filter((b) => b.cardId === card?.id).sort((a, b) => b.month.localeCompare(a.month));
    options(billSelect, cardBills.map((b) => [b.id, b.month]), "尚無帳單");
    const bill = cardBills.find((b) => b.id === billSelect.value);
    root.querySelectorAll("button").forEach((b) => b.disabled = busy);
    el("card-edit").disabled = busy || !card;
    el("card-archive").disabled = busy || !card || card.archived;
    el("bill-edit").disabled = busy || !bill;
    addBill.disabled = busy || !card || card.archived;
    addPayment.disabled = busy || !bill;
    billSelect.disabled = busy || !bill;
    root.querySelectorAll("form").forEach((form) => { form.dataset.busy = String(busy); });
    if (bill) {
      const summary = summarizeCreditBill(bill, payments, todayString());
      el("bill-summary").textContent = `${summary.status} · 應繳 ${formatCurrency(bill.amount)} · 已繳 ${formatCurrency(summary.paid)} · ${summary.remaining < 0 ? "溢繳" : "剩餘未繳"} ${formatCurrency(Math.abs(summary.remaining))} · 截止 ${bill.dueDate}${bill.note ? ` · ${bill.note}` : ""}`;
    } else el("bill-summary").textContent = "尚無帳單";
    const old = payments.find((p) => p.id === editingPayment);
    options(field(paymentForm, "walletId"), wallets.filter((w) => !w.archived || (old?.affectsWallet && old.walletId === w.id)).map((w) => [w.id, `${w.name}${w.archived ? "（已封存）" : ""}`]), "請選擇付款錢包");
    el("payment-list").replaceChildren();
    const visible = payments.filter((p) => p.billId === bill?.id).sort((a, b) => b.date.localeCompare(a.date));
    if (!visible.length) el("payment-list").textContent = "尚無還款紀錄";
    visible.forEach((payment) => {
      const item = document.createElement("article"); item.className = "status-message";
      const text = document.createElement("p"); text.textContent = `${payment.date} · ${formatCurrency(payment.amount)} · ${payment.affectsWallet ? `${wallets.find((w) => w.id === payment.walletId)?.name || "付款錢包"} · 計入預算` : "只記錄還款"}${payment.note ? ` · ${payment.note}` : ""}`;
      const actions = document.createElement("div"); actions.className = "budget-actions";
      for (const [label, handler] of [["編輯", () => editPayment(payment)], ["刪除", () => { if (confirm("刪除這筆還款？已扣錢包的金額會回補。")) action(async () => { await saveCreditPayment(payment.id, payment.billId, null); resetForms(); }); }]]) {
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
  ["card", "bill", "payment"].forEach((name) => el(`${name}-cancel`).onclick = () => { resetForms(); render(); });
  el("card-edit").onclick = () => {
    const card = cards.find((c) => c.id === cardSelect.value); if (!card) return;
    editingCard = card.id; field(cardForm, "name").value = card.name; field(cardForm, "owner").value = card.owner;
    openForm("card", "編輯信用卡");
  };
  el("card-archive").onclick = () => {
    const card = cards.find((c) => c.id === cardSelect.value);
    if (card && confirm("封存這張信用卡？歷史帳單與還款仍會保留。")) action(() => saveCreditCard(card.id, card.name, card.owner, true));
  };
  el("bill-edit").onclick = () => {
    const bill = bills.find((b) => b.id === billSelect.value); if (!bill) return;
    editingBill = bill.id;
    ["month", "amount", "dueDate", "note"].forEach((key) => field(billForm, key).value = bill[key] ?? "");
    field(billForm, "month").disabled = true;
    openForm("bill", "編輯帳單");
  };
  cardForm.onsubmit = (event) => {
    event.preventDefault(); const data = Object.fromEntries(new FormData(cardForm)); const id = editingCard;
    action(async () => { await saveCreditCard(id, data.name, data.owner, cards.find((c) => c.id === id)?.archived || false); resetForms(); });
  };
  billForm.onsubmit = (event) => {
    event.preventDefault(); const data = Object.fromEntries(new FormData(billForm)); data.month = field(billForm, "month").value;
    const cardId = cardSelect.value, editing = Boolean(editingBill);
    action(async () => { await saveCreditBill(cardId, data, editing); resetForms(); });
  };
  paymentForm.onsubmit = (event) => {
    event.preventDefault(); const data = Object.fromEntries(new FormData(paymentForm)); data.affectsWallet = field(paymentForm, "affectsWallet").checked;
    const id = editingPayment, billId = billSelect.value;
    action(async () => { await saveCreditPayment(id, billId, data); resetForms(); });
  };
  resetForms(); render();
  return {
    setWallets(next) { wallets = next; render(); },
    start(user) {
      generation++;
      unsubscribers.forEach((unsubscribe) => unsubscribe()); unsubscribers = [];
      selectedCard = "";
      cards = []; bills = []; payments = []; wallets = []; resetForms(); status(); render();
      if (!user) return;
      const session = generation;
      for (const name of ["creditCards", "creditCardBills", "creditCardPayments"]) unsubscribers.push(subscribeCreditData(name, (data) => {
        if (session !== generation) return;
        if (name === "creditCards") cards = data;
        if (name === "creditCardBills") bills = data;
        if (name === "creditCardPayments") payments = data;
        render();
      }, (error) => { if (session === generation) status(error.code === "permission-denied" ? "信用卡資料讀取失敗，請發布新版 Firestore 規則後重新登入。" : error.message); }));
    }
  };
}
