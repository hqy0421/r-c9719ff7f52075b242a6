import { valueLabel } from "../contract/catalog.js";
import { compareArchived, localSamples, sampleCard } from "../review/history.js";
import { chooser, clockText, element, fold, listRows, section, table, wrap } from "./elements.js";

const findings = {
  shared: "同一席次同一回执",
  independent: "分别取样",
  different: "一侧无实证要求"
};
function sampleDropdown(title, samples, selected, change) {
  const options = samples.map(sample => {
    const card = sampleCard(sample);
    return {
      value: String(card.id),
      title: card.id + " · " + card.seat + " · " + card.title
    };
  });
  return chooser(title, options, selected, value => change(Number(value)));
}
function sampleSlip(card) {
  return wrap("article", "archive-slip " + card.lighting,
    element("strong", "", card.title),
    element("p", "muted", card.narrative),
    listRows([
      ["席位", card.seat],
      ["合同", card.edition],
      ["留样时间", clockText(card.at)],
      ["留样画面", "席次 " + card.instance + " · 修订 " + card.revision],
      ["实证数", card.witnesses]
    ], "")
  );
}
function archiveDiff(report) {
  const fieldRows = report.fields.map(item => [
    item.title,
    valueLabel(item.left),
    valueLabel(item.right),
    item.equal ? "相符" : "不同"
  ]);
  const evidenceRows = report.evidence.map(item => [
    item.title,
    item.left ?? "—",
    item.right ?? "—",
    findings[item.finding]
  ]);
  return wrap("div", "",
    wrap("div", "pair-grid", sampleSlip(report.left), sampleSlip(report.right)),
    report.sameSeat ? null : element("p", "muted", "两张样张分别来自不同席位。"),
    fold("留样画面对照", table(["项目", "左样张", "右样张", "结论"], fieldRows, "留样画面")),
    fold("留样依据对照", table(["项目", "左回执", "右回执", "结论"], evidenceRows, "留样实证"))
  );
}
export function archivePane(state, preferences, update) {
  const mode = chooser("样张范围", [
    { title: "全部样张", value: "all" },
    { title: "当前席位", value: "current" },
    { title: "其他席位", value: "others" }
  ], preferences.mode, value => {
    preferences.mode = value;
    update();
  });
  const filtered = localSamples(state.samples, state.seat, preferences.mode);
  if (filtered.length < 2) {
    return section("留样对照", mode, element("p", "empty", "此范围要有至少两张样张。"));
  }
  const first = filtered.find(sample => sample.id === preferences.first) ?? filtered[0];
  const alternatives = filtered.filter(sample => sample.id !== first.id);
  const second = alternatives.find(sample => sample.id === preferences.second) ?? alternatives[0];
  const compare = compareArchived(first, second);
  return section("留样对照", mode, wrap("div", "editor-row",
    sampleDropdown("左样张", filtered, first.id, id => { preferences.first = id; update(); }),
    sampleDropdown("右样张", alternatives, second.id, id => { preferences.second = id; update(); })
  ), archiveDiff(compare));
}
