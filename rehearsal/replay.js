import { actionNames, valueLabel } from "../contract/catalog.js";
import { matchFields } from "../preview/comparison.js";

function asFields(state) {
  return Object.fromEntries(actionNames().map(field => [field, state[field]]));
}
function plannedStep(step) {
  const result = {
    action: step.action,
    value: step.value,
    title: step.title,
    status: step.status,
    fields: { ...step.fields }
  };
  if (step.reuse !== undefined) result.reuse = step.reuse;
  return result;
}
export function replayPlan(run, slot, surface, busy) {
  const reasons = [];
  const requirements = [];
  if (!run || !slot || !surface) return { ok: false, requirements, reasons: ["缺少场次或本席画面"] };
  if (run.state === "running") reasons.push("请等待该场结束");
  if (run.seat !== slot.seat) reasons.push("原场单属于另一席");
  if (slot.phase !== "ready") reasons.push("请接通本席");
  if (busy) reasons.push("本席正在走另一场");
  const start = asFields(run.initial);
  const diff = matchFields(surface, start);
  for (const row of diff.differences) {
    requirements.push({
      field: row.field,
      message: row.title + "需恢复为" + valueLabel(row.expected),
      current: row.actual,
      required: row.expected
    });
  }
  if (requirements.length) reasons.push("请按原始起场要求恢复本席画面");
  if (reasons.length) return { ok: false, requirements, reasons };
  return {
    ok: true,
    requirements,
    reasons,
    program: {
      seat: run.seat,
      key: run.key,
      title: "复排 · " + run.program.title.replace(/^(复排 · )+/, ""),
      start,
      repeatOf: run.id,
      steps: run.program.steps.map(plannedStep)
    }
  };
}
