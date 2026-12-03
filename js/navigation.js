export const views = {
  entry: "記一筆", wallet: "我的錢包", budget: "預算", records: "支出紀錄",
  income: "收入", transfer: "轉帳", topup: "共享儲值", adjustment: "調整餘額",
  ledger: "錢包流水", credit: "信用卡", stats: "支出統計", more: "更多"
};
export const primaryViews = ["entry", "wallet", "budget", "records", "more"];
export const transactionViews = ["income", "transfer", "topup", "adjustment"];
export function normalizeView(value) {
  return Object.hasOwn(views, value) ? value : "entry";
}
export function initialView(hash, saved) {
  return normalizeView(hash ? hash.slice(1) : saved || "entry");
}
export function startNavigation(onChange) {
  let previous = "";
  const render = () => {
    if (previous && document.querySelector('form[data-busy="true"]')) {
      history.replaceState(null, "", `#${previous}`);
      return;
    }
    const view = initialView(location.hash, localStorage.getItem("activeView"));
    if (location.hash !== `#${view}`) history.replaceState(null, "", `#${view}`);
    localStorage.setItem("activeView", view);
    onChange(view, previous);
    previous = view;
  };
  document.addEventListener("click", (event) => {
    const button = event.target.closest("[data-target-view]");
    if (!button) return;
    event.preventDefault();
    const view = normalizeView(button.dataset.targetView);
    if (location.hash === `#${view}`) render();
    else location.hash = view;
  });
  window.addEventListener("hashchange", render);
  render();
  return (view) => {
    const target = normalizeView(view);
    history.pushState(null, "", `#${target}`);
    render();
  };
}
