import { getProgram, programList } from "../rehearsal/programs.js";
import { valueLabel } from "../contract/catalog.js";
import { button, chooser, clockText, element, fold, listRows, outcome, pill, section, table, wrap } from "./elements.js";

const states = {
  running: "等待回执",
  stopped: "已停场",
  failed: "未通过",
  passed: "已走完"
};
function resultDetails(result) {
  const rows = result.differences.map(item => [
    item.title,
    "应为" + valueLabel(item.expected) + "，当时为" + valueLabel(item.actual)
  ]);
  return wrap("div", "step-details",
    listRows([
      ["交付号", result.id],
      ["回执", result.serial],
      ["修订", result.revision]
    ], ""),
    rows.length ? listRows(rows, "") : null
  );
}
function runCard(run) {
  if (!run) return element("p", "empty", "本席还没有排练记录。");
  const line = wrap("div", "seat-title",
    element("strong", "", run.title + " · 场 " + run.id),
    pill(states[run.state], run.state === "passed" ? "good" : "neutral")
  );
  line.dataset.runState = run.state;
  const steps = element("ol", "run-steps");
  for (const [index, step] of run.program.steps.entries()) {
    const result = run.results[index];
    const item = element("li");
    const description = element("span", "", step.title);
    if (result) {
      item.append(fold(step.title, wrap("div", "", outcome(result.status), resultDetails(result))));
    } else {
      item.append(description, element("small", "", index === run.index && run.state === "running" ? "等候中" : "未执行"));
    }
    steps.append(item);
  }
  return wrap("article", "run", line, steps,
    element("p", "muted", run.reason || "等待本步交付"),
    element("small", "caption", clockText(run.started) + " · 席次 " + run.instance)
  );
}
export function rehearsalPane(state, preferences, bench, update) {
  const programs = programList(state.seat);
  const selected = getProgram(preferences.program);
  const eligible = bench.runner.eligible(selected.key, state.slot, state.surface);
  const select = chooser("剧目", programs.map(item => ({ value: item.key, title: item.title })),
    selected.key, value => {
      preferences.program = value;
      update();
    });
  const steps = selected.steps.map((step, index) => [
    index + 1,
    step.title,
    outcome(step.status),
    step.reuse === undefined ? "新交付" : "沿用第 " + (step.reuse + 1) + " 步"
  ]);
  const history = state.completed.map(run => fold("场 " + run.id + " · " + run.title, runCard(run)));
  const controls = wrap("div", "commands",
    button("开始排练", () => { bench.start(state.seat, selected.key); update(); }, {
      primary: true, disabled: !eligible.ok, id: "start"
    }),
    button("停场", () => { bench.runner.cancel(state.seat, "操作员停场"); update(); }, {
      disabled: state.latest?.state !== "running", id: "stop"
    })
  );
  return section("交付排练", select,
    element("p", "muted", selected.purpose),
    fold("逐步约定", table(["步", "动作", "预期", "交付号"], steps, "排练步骤")),
    controls,
    eligible.ok ? null : element("p", "constraint", eligible.reasons.join(" / ")),
    runCard(state.latest),
    fold("已结束场次 · " + history.length, wrap("div", "", ...history))
  );
}
