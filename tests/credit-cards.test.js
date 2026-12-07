export async function runCreditTests(creditSource, statsSource, walletSource) {
  let data = new Map(), sequence = 0, count = 0;
  const assert = (condition, message) => { if (!condition) throw new Error(message); count++; };
  const collection = (_, name) => name;
  const doc = (...args) => {
    const path = args.length === 1 ? `${args[0]}/generated${++sequence}` : `${args[1]}/${args[2]}`;
    return { path, id: path.split("/")[1] };
  };
  const increment = (value) => ({ delta: value });
  const runTransaction = async (_, callback) => {
    const writes = [];
    const result = await callback({
      get: async (path) => {
        path = path.path;
        assert(writes.length === 0, "Reads must precede writes");
        return { exists: () => data.has(path), data: () => data.get(path) };
      },
      set: (path, value) => writes.push(["set", path.path, value]),
      update: (path, value) => writes.push(["update", path.path, value]),
      delete: (path) => writes.push(["delete", path.path])
    });
    const next = new Map(data);
    for (const [type, path, value] of writes) {
      if (type === "delete") { next.delete(path); continue; }
      if (type === "set") { next.set(path, value); continue; }
      if (!next.has(path)) throw new Error("Missing document");
      const updated = { ...next.get(path) };
      for (const [key, item] of Object.entries(value)) updated[key] = item && typeof item === "object" && "delta" in item ? updated[key] + item.delta : item;
      next.set(path, updated);
    }
    data = next;
    return result;
  };
  const source = creditSource.replace(/^import .*;\r?\n/gm, "").replace(/export /g, "");
  const api = new Function("collection", "doc", "onSnapshot", "runTransaction", "serverTimestamp", "increment", "db", `${source}; return { saveCreditCard, saveCreditBill, saveCreditPayment, summarizeCreditBill, summarizeCreditCard };`)(collection, doc, () => {}, runTransaction, () => "timestamp", increment, {});
  const stats = new Function(`${statsSource.replace(/export /g, "")}; return calculateBudgetSummaries;`)();
  data.set("creditCards/card", { name: "Card", archived: false });
  data.set("wallets/a", { balance: 20000 });
  data.set("wallets/b", { balance: 10000 });
  const billEntry = { month: "2026-12", amount: 10000, dueDate: "2026-12-20", note: "" };
  const billId = await api.saveCreditBill("card", billEntry);
  async function rejects(work, label) { let rejected = false; try { await work(); } catch { rejected = true; } assert(rejected, label); }
  await rejects(() => api.saveCreditBill("card", billEntry), "Duplicate bill blocked");
  const payment = { amount: 3000, date: "2026-12-03", affectsWallet: true, walletId: "a" };
  await api.saveCreditPayment("", billId, payment);
  const paymentPath = [...data.keys()].find((key) => key.startsWith("creditCardPayments/"));
  const id = paymentPath.split("/")[1];
  const bill = { ...data.get(`creditCardBills/${billId}`), id: billId };
  const summary = () => api.summarizeCreditBill(bill, [data.get(paymentPath)].filter(Boolean), "2026-12-03");
  assert(summary().remaining === 7000, "3000 payment leaves 7000");
  assert(data.get("wallets/a").balance === 17000, "Wallet deducted");
  const budget = [{ walletIds: ["a"], amount: 10000, startDate: "2026-12-01", endDate: "2026-12-31" }];
  const transactions = () => [...data.entries()].filter(([key]) => key.startsWith("walletTransactions/")).map(([, value]) => value);
  assert(stats(budget, [], [], "2026-12-03", transactions())[0].spent === 0, "Repayment is not a second expense");
  await api.saveCreditPayment(id, billId, { ...payment, amount: 4000 });
  assert(summary().remaining === 6000 && data.get("wallets/a").balance === 16000, "Editing amount applies difference");
  await api.saveCreditPayment(id, billId, { ...payment, amount: 4000, walletId: "b" });
  assert(data.get("wallets/a").balance === 20000 && data.get("wallets/b").balance === 6000, "Changing wallet reverses previous debit");
  await api.saveCreditPayment(id, billId, { ...payment, affectsWallet: false });
  assert(data.get("wallets/b").balance === 10000 && transactions().length === 0, "Unlinking restores wallet and removes budget entry");
  await api.saveCreditPayment(id, billId, payment);
  await api.saveCreditPayment(id, billId, null);
  assert(data.get("wallets/a").balance === 20000 && !data.has(paymentPath) && transactions().length === 0, "Deleting reverses linked payment");
  for (const amount of [0, -1, NaN]) await rejects(() => api.saveCreditPayment("", billId, { ...payment, amount }), "Invalid payment blocked");
  await rejects(() => api.saveCreditPayment("", billId, { ...payment, walletId: "missing" }), "Missing wallet blocked atomically");
  assert(data.get("wallets/a").balance === 20000 && transactions().length === 0, "Failed operation leaves balances unchanged");
  assert(api.summarizeCreditBill(bill, [{ billId, amount: 11000 }], "2026-12-03").status === "溢繳", "Overpayment status");
  assert(api.summarizeCreditBill(bill, [], "2026-12-21").status === "逾期", "Overdue status");
  assert(api.summarizeCreditBill(bill, [{ billId, amount: 10000 }], "2026-12-21").status === "已繳清", "Paid status");
  await api.saveCreditBill("card", { ...billEntry, amount: 12000 }, true);
  assert(data.get(`creditCardBills/${billId}`).amount === 12000 && data.get("wallets/a").balance === 20000, "Bill edit does not touch wallet");
  await api.saveCreditPayment("", billId, { ...payment, affectsWallet: false });
  await api.saveCreditPayment("", billId, { ...payment, affectsWallet: false, amount: 2000 });
  const allPayments = [...data.entries()].filter(([key]) => key.startsWith("creditCardPayments/")).map(([, value]) => value);
  assert(api.summarizeCreditBill(bill, allPayments, "2026-12-03").paid === 5000, "Installments aggregate");
  assert(transactions().length === 0 && data.get("wallets/a").balance === 20000, "Record-only payments never debit wallet");
  data.set("creditCards/card", { archived: true });
  await rejects(() => api.saveCreditBill("card", { ...billEntry, month: "2027-01" }), "Archived card cannot create bill");
  await api.saveCreditBill("card", { ...billEntry, amount: 9000 }, true);
  assert(data.get(`creditCardBills/${billId}`).amount === 9000, "Archived card historical bill remains editable");
  data.set("wallets/a", { balance: 20000, archived: true });
  await rejects(() => api.saveCreditPayment("", billId, payment), "New payment cannot use archived wallet");
  data.set("wallets/a", { balance: 20000 });
  await api.saveCreditCard("card", "Card", "龍", false, 0);
  const card = () => ({ ...data.get("creditCards/card"), id: "card" });
  const purchases = () => [...data.entries()].filter(([key]) => key.startsWith("expenses/")).map(([key, value]) => ({ ...value, id: key.split("/")[1] }));
  const repayments = () => [...data.entries()].filter(([key]) => key.startsWith("creditCardPayments/")).map(([, value]) => value);
  const balance = () => api.summarizeCreditCard(card(), purchases(), repayments()).remaining;
  assert(balance() === 0, "Old bills and payments excluded from new balance");
  await api.saveCreditCard("card", "Card", "龍", false, 10000);
  assert(balance() === 10000, "Opening debt configurable");
  const walletCode = walletSource.replace(/import\s+[\s\S]*?;\r?\n/g, "").replace(/export /g, "");
  const walletAPI = new Function("collection", "doc", "runTransaction", "serverTimestamp", "increment", "db", `${walletCode}; return { createExpenseWithWallet, saveExpenseWithWallet, removeExpenseWithWallet };`)(collection, doc, runTransaction, () => "timestamp", increment, {});
  const purchase = { walletId: "credit:card", date: "2026-12-07", amount: 1000, category: "餐飲", payer: "龍" };
  await walletAPI.createExpenseWithWallet(purchase);
  const purchaseId = purchases()[0].id;
  assert(balance() === 11000 && data.get("wallets/a").balance === 20000, "Card purchase increases debt without cash debit");
  const creditBudget = [{ walletIds: ["credit:card", "a"], amount: 5000, startDate: "2026-12-01", endDate: "2026-12-31" }];
  const spent = () => stats(creditBudget, purchases(), [], "2026-12-07", transactions())[0].spent;
  assert(spent() === 1000, "Purchase counted immediately");
  const beforePayments = new Set(data.keys());
  await api.saveCreditPayment("", "", payment, "card");
  const repaymentPath = [...data.keys()].find((key) => key.startsWith("creditCardPayments/") && !beforePayments.has(key));
  const repaymentId = repaymentPath.split("/")[1];
  assert(balance() === 8000 && data.get("wallets/a").balance === 17000 && spent() === 1000, "Repayment lowers cash and debt, not budget");
  assert(transactions().find((t) => t.creditCardPaymentId === repaymentId).affectsBudget === false, "New repayment explicitly excluded from budget");
  await api.saveCreditPayment(repaymentId, "", { ...payment, amount: 4000, walletId: "b", date: "2026-12-08" }, "card");
  assert(balance() === 7000 && data.get("wallets/a").balance === 20000 && data.get("wallets/b").balance === 6000, "Repayment wallet and amount edits reverse previous debit");
  await api.saveCreditPayment(repaymentId, "", null, "card");
  assert(balance() === 11000 && data.get("wallets/b").balance === 10000, "Deleting repayment restores debt and cash");
  await rejects(() => api.saveCreditPayment("", "", { ...payment, date: "" }, "card"), "Explicit date required");
  await rejects(() => api.saveCreditPayment("", "", { ...payment, affectsWallet: false }, "card"), "New repayment must debit wallet");
  await rejects(() => api.saveCreditPayment("", "", { ...payment, walletId: "missing" }, "card"), "Missing wallet rejects atomically");
  for (const amount of [0, -1, NaN]) await rejects(() => api.saveCreditPayment("", "", { ...payment, amount }, "card"), "Invalid repayment");
  await walletAPI.saveExpenseWithWallet(purchaseId, { ...purchase, amount: 2000 });
  assert(balance() === 12000 && spent() === 2000, "Editing purchase updates debt and budget");
  await walletAPI.saveExpenseWithWallet(purchaseId, { ...purchase, walletId: "a" });
  assert(balance() === 10000 && data.get("wallets/a").balance === 19000, "Move card purchase to cash wallet");
  await walletAPI.saveExpenseWithWallet(purchaseId, purchase);
  assert(balance() === 11000 && data.get("wallets/a").balance === 20000, "Move cash purchase back to credit");
  await walletAPI.removeExpenseWithWallet(purchaseId);
  assert(balance() === 10000 && spent() === 0, "Deleting purchase reverses debt and budget");
  await api.saveCreditPayment("", "", { ...payment, amount: 12000 }, "card");
  assert(balance() === -2000, "Overpayment retained as credit");
  await api.saveCreditCard("card", "Card", "龍", true);
  assert(card().openingBalance === 10000, "Archive preserves opening debt");
  await rejects(() => walletAPI.createExpenseWithWallet(purchase), "Archived card blocks new purchases");
  assert(data.has(`creditCardBills/${billId}`), "Legacy history preserved");
  return `${count} assertions passed`;
}
