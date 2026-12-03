export async function runCreditTests(creditSource, statsSource) {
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
  const api = new Function("collection", "doc", "onSnapshot", "runTransaction", "serverTimestamp", "increment", "db", `${source}; return { saveCreditBill, saveCreditPayment, summarizeCreditBill };`)(collection, doc, () => {}, runTransaction, () => "timestamp", increment, {});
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
  assert(stats(budget, [], [], "2026-12-03", transactions())[0].spent === 3000, "Budget counts linked payment once");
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
  return `${count} assertions passed`;
}
