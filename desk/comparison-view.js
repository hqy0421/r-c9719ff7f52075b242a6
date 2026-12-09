import { compareRuns, discrepancyText, runCondition } from "../rehearsal/comparison.js";
import { valueLabel } from "../contract/catalog.js";
import { chooser, clockText, element, fold, listRows, outcome, pill, section, table, wrap } from "./elements.js";

function chooseRun(runs, label, current, change) {
  const options = runs.map(run => ({
    value: String(run.id),
    title: "场 " + run.id + " · " + run.title + " · 席次 " + run.instance
  }));
  return chooser(label, options, current, value => change(Number(value)));
}
function runData(run) {
  return [
    ["场", run.id],
    ["席次", run.instance],
    ["起场", clockText(run.started)],
    ["用时", run.duration === null ? "未结束" : run.duration + " 毫秒"]
  ];
}
function pairData(a, b) {
  return wrap("div", "pair-grid", listRows(runData(a), ""), listRows(runData(b), ""));
}
function optionLabel(row) {
  const left = row.left?.index;
  const right = row.right?.index;
  const label = row.left?.title ?? row.right.title;
  return (left === undefined ? "—" : left + 1) + " / " +
    (right === undefined ? "—" : right + 1) + " · " + label;
}
function diffTable(diffs, label) {
  return table(["字段", "第一场", "第二场", "核对"], diffs.map(row => [
    row.title,
    valueLabel(row.left),
    valueLabel(row.right),
    row.equal ? "相同" : "有变化"
  ]), label);
}
function renderOutcome(step) {
  if (!step) return "无对应步";
  if (!step.outcome) return "未执行";
  return outcome(step.outcome.status);
}
function resultBody(report, differencesOnly) {
  const rows = report.rows.filter(row => !differencesOnly || row.verdict !== "agreed");
  if (!rows.length) return element("p", "empty", "此条件下没有差异步。");
  return table(["步位", "第一场", "第二场", "比对结论"], rows.map(row => [
    optionLabel(row),
    renderOutcome(row.left),
    renderOutcome(row.right),
    discrepancyText(row)
  ]), "双场排练结果");
}
export function comparisonPane(state, preferences, update) {
  const filters = [
    { value: "all", title: "全部已结束场次" },
    { value: "passing", title: "已走完的场次" },
    { value: "stopped", title: "停场或失败场次" }
  ];
  const filter = chooser("选场范围", filters, preferences.filter, value => {
    preferences.filter = value;
    update();
  });
  const runs = state.completed.filter(run => runCondition(run, preferences.filter));
  if (runs.length < 2) {
    return section("对照排练", filter, element("p", "empty", "此范围需要两场已结束的本席排练。"));
  }
  const first = runs.find(run => run.id === preferences.first) ?? runs[0];
  const remaining = runs.filter(run => run.id !== first.id);
  const second = remaining.find(run => run.id === preferences.second) ?? remaining[0];
  const report = compareRuns(first, second);
  const controls = wrap("div", "editor-row",
    chooseRun(runs, "第一场", first.id, id => {
      preferences.first = id;
      update();
    }),
    chooseRun(remaining, "第二场", second.id, id => {
      preferences.second = id;
      update();
    })
  );
  const differenceControl = chooser("排练步骤显示", [
    { value: "all", title: "全部步" },
    { value: "different", title: "差异步" }
  ], preferences.show, value => {
    preferences.show = value;
    update();
  });
  const judgement = report.reproduced ? "已复现" : report.comparable ? "可比但有差异" : "走位或起场条件有差异";
  return section("对照排练", filter, controls,
    wrap("div", "seat-title", pill(judgement, report.reproduced ? "good" : "neutral"),
      element("span", "caption", report.counts.agreed + " 步相符")),
    fold("场次记录", pairData(report.left, report.right)),
    fold("起场画面", diffTable(report.start, "起场比对")),
    fold("终场画面", diffTable(report.end, "终场比对")),
    differenceControl,
    resultBody(report, preferences.show === "different")
  );
}
