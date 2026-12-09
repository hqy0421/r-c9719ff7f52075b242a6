import { readingPlan, readingRecords, nextReadingAction } from "../preview/reading.js";
import { button, element, fold, listRows, outcome, pill, section, table, wrap } from "./elements.js";

function pathTable(plan) {
  const rows = readingRecords(plan).map(entry => [
    entry.index + 1,
    entry.title,
    entry.category,
    entry.position
  ]);
  return table(["顺序", "展签", "内容", "位置"], rows, "讲解顺序");
}
function readingNotes(plan) {
  const note = plan.entries.find(entry => entry.current);
  if (!note) return null;
  return fold("当前讲解提示", wrap("div", "",
    listRows([
      ["讲解板", plan.panel],
      ["显示档位", plan.caption],
      ["当前位置", (note.index + 1) + " / " + plan.entries.length]
    ], ""),
    element("p", "muted", note.body)
  ));
}
function lastAdvance(run) {
  if (!run || run.key !== "reading-next") return null;
  const receipt = run.results[0];
  return wrap("div", "commands", pill("最近走位"), receipt ? outcome(receipt.status) :
    element("span", "caption", run.reason || "等候回执"));
}
export function walkPane(state, bench, update) {
  const plan = readingPlan(state.surface);
  if (!plan) return null;
  const next = nextReadingAction(state.surface);
  const advance = button(next ? "讲下一签 · " + next.title : "已到展区末签", () => {
    bench.advance(state.seat);
    update();
  }, {
    primary: true,
    id: "advance",
    disabled: !next || state.latest?.state === "running" || state.slot?.phase !== "ready"
  });
  return section("讲解走位",
    wrap("div", "seat-title", element("strong", "", plan.zone), advance),
    pathTable(plan),
    readingNotes(plan),
    lastAdvance(state.latest)
  );
}
