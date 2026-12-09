import { deliveryStatuses } from "../contract/wire.js";
import { actionInfo, valueLabel } from "../contract/catalog.js";
import { compareSurface } from "../preview/comparison.js";
import { button, chooser, clockText, element, fold, listRows, outcome, section, statusLabel, table, wrap } from "./elements.js";

function detailsFor(row) {
  const diffs = compareSurface(row.before, row.after).filter(item => !item.equal);
  const facts = [
    ["席次", row.intent.instance],
    ["交付号", row.intent.id],
    ["动作", actionInfo(row.intent.action).title],
    ["值", valueLabel(row.intent.value)],
    ["接收", clockText(row.at)],
    ["原回执", row.original ?? "本条首收"],
    ["画面修订", row.before.revision + " → " + row.after.revision]
  ];
  for (const item of diffs) {
    facts.push([item.title, valueLabel(item.left) + " → " + valueLabel(item.right)]);
  }
  return listRows(facts, "");
}
function summaryPane(summary) {
  if (!summary) return element("p", "empty", "本席账页尚未建立");
  const counts = Object.entries(summary.counts).sort((left, right) => right[1] - left[1]);
  const meter = element("meter");
  meter.min = 0;
  meter.max = summary.capacity;
  meter.value = summary.used;
  meter.setAttribute("aria-label", "已结算交付号");
  const label = element("span", "caption", summary.used + " / " + summary.capacity + " 个交付号");
  const rows = counts.map(([code, count]) => [statusLabel(code), count]);
  return wrap("div", "ledger-summary",
    wrap("div", "meter-row", meter, label),
    fold("累计结论 · " + summary.total, listRows(rows, "还没有到达本席的交付。"))
  );
}
export function receiptPane(state, preferences, update) {
  const options = [{ title: "全部结论", value: "all" }];
  for (const code of deliveryStatuses) options.push({ title: statusLabel(code), value: code });
  const filter = chooser("筛选回执", options, preferences.filter, value => {
    preferences.filter = value;
    preferences.receipt = null;
    preferences.page = 0;
    update();
  });
  const size = 6;
  const maxPage = Math.max(0, Math.ceil(state.events.length / size) - 1);
  const page = Math.min(preferences.page, maxPage);
  const events = state.events.slice(page * size, (page + 1) * size);
  const rows = events.map(row => {
    const select = button("查看 " + row.serial, () => {
      preferences.receipt = row.serial;
      update();
    });
    return [
      select,
      row.intent.id,
      actionInfo(row.intent.action).title,
      valueLabel(row.intent.value),
      outcome(row.status)
    ];
  });
  const selected = state.events.find(row => row.serial === preferences.receipt);
  const pager = wrap("nav", "commands",
    button("较新", () => { preferences.page = page - 1; update(); }, { disabled: page === 0 }),
    element("span", "caption", (page + 1) + " / " + (maxPage + 1)),
    button("较早", () => { preferences.page = page + 1; update(); }, { disabled: page === maxPage })
  );
  const discards = Object.entries(state.discards);
  return section("本席回执",
    summaryPane(state.summary),
    filter,
    rows.length ? table(["回执", "交付号", "动作", "值", "结论"], rows, "回执列表") :
      element("p", "empty", "此条件下尚无回执。"),
    pager,
    selected ? detailsFor(selected) : null,
    fold("宿主未登记消息计数", listRows(discards, "尚无丢弃记录。"))
  );
}
