import { collection, doc, onSnapshot, runTransaction, serverTimestamp, increment } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";
import { db } from "./firebase.js";

export function subscribeCreditData(name, next, error) {
  return onSnapshot(collection(db, name), (snapshot) => next(snapshot.docs.map((item) => ({ ...item.data(), id: item.id }))), error);
}

function money(value, allowZero = false) {
  const amount = Number(value);
  if (!Number.isSafeInteger(amount) || amount < (allowZero ? 0 : 1)) throw new Error("請輸入有效的整數金額");
  return amount;
}

export function saveCreditCard(id, name, owner, archived = false, openingBalance) {
  if (!name.trim() || !["龍", "卡皮巴拉", "共同"].includes(owner)) throw new Error("請填寫信用卡名稱與持有人");
  const ref = id ? doc(db, "creditCards", id) : doc(collection(db, "creditCards"));
  return runTransaction(db, async (tx) => {
    const old = await tx.get(ref);
    if (id && !old.exists()) throw new Error("信用卡已不存在");
    tx.set(ref, { ...old.data(), name: name.trim(), owner, archived, openingBalance: money(openingBalance ?? old.data()?.openingBalance ?? 0, true), createdAt: old.data()?.createdAt || serverTimestamp(), updatedAt: serverTimestamp() });
    return ref.id;
  });
}

export function saveCreditBill(cardId, entry, editing = false) {
  const amount = money(entry.amount, true);
  if (!/^\d{4}-\d{2}$/.test(entry.month) || !/^\d{4}-\d{2}-\d{2}$/.test(entry.dueDate)) throw new Error("請填寫帳單月份與截止日");
  const ref = doc(db, "creditCardBills", `${cardId}_${entry.month}`);
  return runTransaction(db, async (tx) => {
    const card = await tx.get(doc(db, "creditCards", cardId));
    const old = await tx.get(ref);
    if (!card.exists()) throw new Error("信用卡已不存在");
    if (!editing && card.data().archived) throw new Error("已封存信用卡不能新增帳單");
    if (old.exists() !== editing) throw new Error(editing ? "帳單已不存在" : "這個月份已有帳單，請選取後編輯");
    tx.set(ref, { cardId, ...entry, amount, createdAt: old.data()?.createdAt || serverTimestamp(), updatedAt: serverTimestamp() });
    return ref.id;
  });
}

export function saveCreditPayment(id, billId, entry, cardId = "") {
  const ref = id ? doc(db, "creditCardPayments", id) : doc(collection(db, "creditCardPayments"));
  const next = entry ? { billId, date: entry.date, amount: money(entry.amount), note: entry.note || "", affectsWallet: entry.affectsWallet === true, walletId: entry.affectsWallet ? entry.walletId : "" } : null;
  if (next && (!/^\d{4}-\d{2}-\d{2}$/.test(next.date) || (next.affectsWallet && !next.walletId))) throw new Error("請填寫日期及付款錢包");
  return runTransaction(db, async (tx) => {
    const snapshot = await tx.get(ref);
    const old = snapshot.data();
    if (id && !snapshot.exists()) throw new Error("還款紀錄已不存在");
    if (old && old.billId !== billId) throw new Error("還款所屬帳單不一致");
    if (old && cardId && old.cardId !== cardId) throw new Error("還款所屬信用卡不一致");
    const bill = await tx.get(doc(db, billId ? "creditCardBills" : "creditCards", billId || cardId));
    if (!bill.exists()) throw new Error("信用卡或帳單已不存在");
    if (!billId && next && !next.affectsWallet) throw new Error("還款必須指定付款錢包");
    const paymentCardId = billId ? bill.data().cardId : cardId;
    const deltas = new Map();
    if (old?.affectsWallet) deltas.set(old.walletId, money(old.amount));
    if (next?.affectsWallet) deltas.set(next.walletId, (deltas.get(next.walletId) || 0) - next.amount);
    // Read all affected wallets before issuing any writes.
    for (const walletId of deltas.keys()) {
      const wallet = await tx.get(doc(db, "wallets", walletId));
      if (!wallet.exists()) throw new Error("付款錢包已不存在");
      if (next?.affectsWallet && next.walletId === walletId && wallet.data().archived && !(old?.affectsWallet && old.walletId === walletId)) throw new Error("請選擇未封存的付款錢包");
    }
    const updatedAt = serverTimestamp();
    for (const [walletId, delta] of deltas) tx.update(doc(db, "wallets", walletId), { balance: increment(delta), updatedAt });
    const linked = doc(db, "walletTransactions", `creditPayment_${ref.id}`);
    if (next) {
      tx.set(ref, { ...next, cardId: paymentCardId, createdAt: old?.createdAt || updatedAt, updatedAt });
      if (next.affectsWallet) tx.set(linked, { type: "creditCardPayment", walletId: next.walletId, toWalletId: "", amount: next.amount, date: next.date, note: next.note, creditCardPaymentId: ref.id, billId, cardId: paymentCardId, affectsBudget: false, createdAt: old?.createdAt || updatedAt, updatedAt });
      else tx.delete(linked);
    } else {
      tx.delete(ref);
      tx.delete(linked);
    }
  });
}

export function summarizeCreditCard(card, expenses, payments) {
  const spent = expenses.filter((e) => e.walletId === `credit:${card.id}`).reduce((sum, e) => sum + Number(e.amount), 0);
  const paid = payments.filter((p) => p.cardId === card.id && !p.billId).reduce((sum, p) => sum + Number(p.amount), 0);
  return { spent, paid, remaining: Number(card.openingBalance || 0) + spent - paid };
}

export function summarizeCreditBill(bill, payments, today) {
  const paid = payments.filter((p) => p.billId === bill.id).reduce((sum, p) => sum + Number(p.amount), 0);
  const remaining = Number(bill.amount) - paid;
  const status = remaining < 0 ? "溢繳" : remaining === 0 ? "已繳清" : bill.dueDate < today ? "逾期" : paid > 0 ? "部分繳款" : "未繳";
  return { paid, remaining, status };
}
