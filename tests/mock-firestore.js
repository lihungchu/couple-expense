const today = new Date();
const date = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
export const fixture = {
  wallets: [
    { id: "personal", name: "個人錢包", owner: "龍", balance: 20000, archived: false },
    { id: "shared", name: "共同錢包", owner: "共同", balance: 5000, archived: false }
  ],
  expenses: [{ id: "expense1", date, amount: 100, category: "餐飲", walletId: "personal", payer: "龍" },
    { id: "creditExpense1", date, amount: 1000, category: "餐飲", walletId: "credit:card1", payer: "龍" }],
  walletTransactions: [{ id: "income1", date, amount: 200, type: "income", walletId: "personal" }],
  budgets: [{ id: "budget1", name: "當月預算", startDate: `${date.slice(0, 7)}-01`, endDate: `${date.slice(0, 7)}-31`, amount: 10000, walletIds: ["personal"], archived: false }],
  creditCards: [{ id: "card1", name: "測試信用卡", owner: "龍", archived: false }],
  creditCardBills: [{ id: "bill1", cardId: "card1", month: date.slice(0, 7), amount: 10000, dueDate: date }],
  creditCardPayments: [{ id: "payment1", billId: "bill1", cardId: "card1", amount: 3000, date, affectsWallet: false, note: "測試還款" },
    { id: "payment2", billId: "", cardId: "card1", amount: 200, date, affectsWallet: true, walletId: "personal" }]
};
export const collection = (_, name) => name;
export const query = (ref) => ref;
export const orderBy = () => null;
export const doc = (...args) => ({ id: args.at(-1) });
export const serverTimestamp = () => null;
export const increment = (amount) => amount;
const listeners = new Map();
export function publishFixture(ref, entries) {
  fixture[ref] = entries;
  for (const next of listeners.get(ref) || []) next({ docs: entries.map(({id, ...data}) => ({ id, data: () => data })) });
}
export function onSnapshot(ref, next) {
  let active = true;
  if (!listeners.has(ref)) listeners.set(ref, new Set());
  listeners.get(ref).add(next);
  queueMicrotask(() => { if (active) next({ docs: (fixture[ref] || []).map(({id, ...data}) => ({ id, data: () => data })) }); });
  return () => { active = false; listeners.get(ref).delete(next); };
}
export async function runTransaction() { throw new Error("模擬儲存失敗"); }
export async function addDoc() { throw new Error("模擬儲存失敗"); }
export async function updateDoc() { throw new Error("模擬儲存失敗"); }
export async function deleteDoc() { throw new Error("模擬儲存失敗"); }
