import { actionInfo, valueLabel } from "../contract/catalog.js";

export function element(name, className, text) {
  const node = document.createElement(name);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
export function wrap(name, className, ...children) {
  const node = element(name, className);
  node.append(...children.filter(child => child !== null && child !== undefined));
  return node;
}
export function button(label, callback, { primary = false, disabled = false, id } = {}) {
  const node = element("button", primary ? "primary" : "secondary", label);
  node.type = "button";
  node.disabled = disabled;
  if (id) node.dataset.control = id;
  node.addEventListener("click", callback);
  return node;
}
export function chooser(label, items, current, change) {
  const select = element("select");
  select.setAttribute("aria-label", label);
  for (const item of items) {
    const option = element("option", "", item.title);
    option.value = item.value;
    option.selected = item.value === String(current);
    select.append(option);
  }
  select.addEventListener("change", () => change(select.value));
  return wrap("label", "choice", element("span", "caption", label), select);
}
export function listRows(rows, emptyText) {
  if (!rows.length) return element("p", "empty", emptyText);
  const list = element("dl", "pairs");
  for (const [key, value] of rows) {
    list.append(element("dt", "", key), element("dd", "", value));
  }
  return list;
}
export function table(headers, records, label) {
  const grid = element("table");
  grid.setAttribute("aria-label", label);
  const head = element("tr");
  for (const heading of headers) {
    const cell = element("th", "", heading);
    cell.scope = "col";
    head.append(cell);
  }
  const body = element("tbody");
  for (const record of records) {
    const line = element("tr");
    for (const value of record) {
      const cell = element("td");
      if (value instanceof Node) cell.append(value);
      else cell.textContent = value;
      line.append(cell);
    }
    body.append(line);
  }
  grid.append(wrap("thead", "", head), body);
  return wrap("div", "table-scroll", grid);
}
export function fold(title, contents, open = false) {
  const details = element("details");
  details.open = open;
  details.append(element("summary", "", title), contents);
  return details;
}
export function section(title, ...contents) {
  return wrap("section", "sheet", element("h2", "", title), ...contents);
}
export function menuActions(action, values) {
  return values.map(value => ({
    title: actionInfo(action) ? valueLabel(value) : value,
    value
  }));
}
export function clockText(at) {
  if (!Number.isFinite(at)) return "—";
  return new Intl.DateTimeFormat("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    fractionalSecondDigits: 3,
    hour12: false
  }).format(at);
}
export const phaseLabels = {
  opening: "等候握手",
  ready: "已接通",
  paused: "暂停中",
  closed: "已下席"
};
const statuses = {
  applied: "已生效",
  unchanged: "画面相同",
  invisible: "不在当前展区",
  "panel-closed": "讲解板已折叠",
  denied: "能力未开放",
  collision: "交付号冲突",
  duplicate: "重复交付",
  "not-ready": "席位未接通",
  full: "本席回执页已满"
};
export function statusLabel(code) {
  return statuses[code] ?? code;
}
export function pill(text, tone = "neutral") {
  return element("span", "pill " + tone, text);
}
export function outcome(code) {
  const tone = code === "applied" || code === "unchanged" ? "good" : "neutral";
  const node = pill(statusLabel(code), tone);
  node.dataset.outcome = code;
  return node;
}
