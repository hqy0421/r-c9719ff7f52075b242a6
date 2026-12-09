import { actionInfo, valueLabel } from "../contract/catalog.js";
import { compareSurface } from "../preview/comparison.js";

function stepKey(step, occurrence) {
  return [step.action, step.value, step.reuse === undefined ? "fresh" : "repeat", occurrence].join("/");
}
function evolution(run) {
  const occurrences = new Map();
  return run.program.steps.map((step, index) => {
    const signature = stepKey(step, 0);
    const occurrence = (occurrences.get(signature) ?? 0) + 1;
    occurrences.set(signature, occurrence);
    const outcome = run.results.find(item => item.index === index) ?? null;
    return {
      index,
      title: step.title,
      expected: step.status,
      fields: { ...step.fields },
      key: stepKey(step, occurrence),
      outcome,
      action: step.action,
      value: step.value
    };
  });
}
function resultRow(left, right) {
  if (!left || !right) {
    return {
      verdict: "different-plan",
      left,
      right,
      dimensions: []
    };
  }
  if (!left.outcome || !right.outcome) {
    return { verdict: "pending", left, right, dimensions: [] };
  }
  const dimensions = compareSurface(left.outcome.after, right.outcome.after);
  const signalsEqual = left.outcome.status === right.outcome.status;
  const same = signalsEqual && dimensions.every(item => item.equal);
  return {
    verdict: same ? "agreed" : "different-outcome",
    left,
    right,
    dimensions
  };
}
function align(left, right) {
  const lengths = Array.from({ length: left.length + 1 },
    () => Array(right.length + 1).fill(0));
  for (let i = left.length - 1; i >= 0; i--) {
    for (let j = right.length - 1; j >= 0; j--) {
      lengths[i][j] = left[i].key === right[j].key
        ? 1 + lengths[i + 1][j + 1]
        : Math.max(lengths[i + 1][j], lengths[i][j + 1]);
    }
  }
  const alignment = [];
  let i = 0;
  let j = 0;
  while (i < left.length || j < right.length) {
    if (left[i] && right[j] && left[i].key === right[j].key) {
      alignment.push(resultRow(left[i++], right[j++]));
    } else if (left[i] && (!right[j] || lengths[i + 1][j] >= lengths[i][j + 1])) {
      alignment.push(resultRow(left[i++], null));
    } else {
      alignment.push(resultRow(null, right[j++]));
    }
  }
  return alignment;
}
function historyIdentity(run) {
  return {
    id: run.id,
    seat: run.seat,
    state: run.state,
    title: run.title,
    instance: run.instance,
    started: run.started,
    duration: run.finished === null ? null : run.finished - run.started
  };
}
export function compareRuns(left, right) {
  if (!left || !right || left.seat !== right.seat || left.id === right.id) return null;
  const rows = align(evolution(left), evolution(right));
  const start = compareSurface(left.initial, right.initial);
  const leftEnd = left.results.at(-1)?.after ?? left.initial;
  const rightEnd = right.results.at(-1)?.after ?? right.initial;
  const counts = { agreed: 0, pending: 0, "different-plan": 0, "different-outcome": 0 };
  for (const row of rows) counts[row.verdict]++;
  const sameStart = start.every(item => item.equal);
  return {
    rows,
    counts,
    start,
    end: compareSurface(leftEnd, rightEnd),
    left: historyIdentity(left),
    right: historyIdentity(right),
    comparable: sameStart && !counts["different-plan"],
    reproduced: sameStart && left.state === "passed" && right.state === "passed" &&
      counts.agreed === rows.length
  };
}
export function runCondition(run, filter) {
  if (filter === "passing") return run.state === "passed";
  if (filter === "stopped") return ["failed", "stopped"].includes(run.state);
  return true;
}
export function discrepancyText(row) {
  if (row.verdict === "different-plan") return "一场缺少此走位";
  if (row.verdict === "pending") return "至少一场无本步回执";
  if (row.verdict === "agreed") return "结果与画面相同";
  const differences = row.dimensions.filter(item => !item.equal);
  if (!differences.length) return "回执结论不同";
  return differences.map(item =>
    actionInfo(item.field).title + "（" + valueLabel(item.left) + " / " + valueLabel(item.right) + "）"
  ).join("、");
}
