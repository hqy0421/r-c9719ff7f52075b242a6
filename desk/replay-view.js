import { replayPlan } from "../rehearsal/replay.js";
import { button, chooser, element, listRows, section, wrap } from "./elements.js";

function optionsFor(runs) {
  return runs.map(run => ({
    title: "场 " + run.id + " · " + run.title,
    value: String(run.id)
  }));
}
export function replayPane(state, preferences, bench, update) {
  if (!state.completed.length) {
    return section("原单复排", element("p", "empty", "结束一场排练后，可按当时的原单重新排练。"));
  }
  const run = state.completed.find(item => item.id === preferences.replay) ?? state.completed[0];
  const verdict = replayPlan(run, state.slot, state.surface, bench.runner.active.has(state.seat));
  const select = chooser("要复排的场次", optionsFor(state.completed), run.id, id => {
    preferences.replay = Number(id);
    update();
  });
  const missing = verdict.requirements.map(item => [item.message, "等待恢复"]);
  return section("原单复排",
    select,
    element("p", "muted", "将原场选定的走位、预期与重送关系重新交给当前子页。"),
    missing.length ? listRows(missing, "") : null,
    verdict.ok ? null : element("p", "constraint", verdict.reasons.join(" / ")),
    wrap("div", "commands",
      button("从头复排", () => {
        bench.replay(state.seat, run.id);
        update();
      }, { disabled: !verdict.ok, id: "replay", primary: true })
    )
  );
}
