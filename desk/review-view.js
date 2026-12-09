import { valueLabel } from "../contract/catalog.js";
import { getProfile } from "../contract/profiles.js";
import { button, chooser, clockText, element, fold, listRows, pill, section, table, wrap } from "./elements.js";

function witnessTable(items) {
  const rows = items.map(item => [
    item.label,
    item.serial === null ? "待送样" : "回执 " + item.serial,
    item.value === null ? "—" : valueLabel(item.value),
    item.revision ?? "—"
  ]);
  return table(["项目", "生效依据", "收件值", "当时修订"], rows, "封样实证");
}
function targetList(items) {
  return listRows(items.map(item => [
    item.field,
    valueLabel(item.actual) + (item.satisfied ? "  ✓" : "  →  " + valueLabel(item.expected))
  ]), "等待画面");
}
export function capturePane(state, bench, preferences, update) {
  const inspection = state.inspection;
  const control = button("留存当前样张", () => {
    const result = bench.capture(state.seat);
    if (result.ok) preferences.sample = result.id;
    update();
  }, { primary: true, disabled: !inspection.ok, id: "capture" });
  const count = inspection.witnesses.filter(row => row.serial !== null).length;
  return section("本席封样",
    wrap("div", "seat-title",
      element("strong", "", "所需生效交付"),
      pill(count + " / " + inspection.witnesses.length, inspection.ok ? "good" : "neutral")
    ),
    witnessTable(inspection.witnesses),
    fold("当前画面条件", targetList(inspection.target)),
    inspection.ok ? null : element("p", "constraint", inspection.reasons.join(" / ")),
    control
  );
}
function sampleSummary(sample) {
  const facts = [
    ["席位", getProfile(sample.seat).title],
    ["取得时间", clockText(sample.at)],
    ["合同版", sample.edition],
    ["席次", sample.instance],
    ["修订", sample.surface.revision]
  ];
  return wrap("div", "",
    listRows(facts, ""),
    fold("样张实证", witnessTable(sample.witnesses))
  );
}
export function shelfPane(state, preferences, bench, update) {
  if (!state.samples.length) {
    return section("样张架", element("p", "empty", "完成封样后可在此逐项比对和采用参考样。"));
  }
  const sample = state.samples.find(item => item.id === preferences.sample) ?? state.samples[0];
  const options = state.samples.map(item => ({
    value: String(item.id),
    title: "样张 " + item.id + " · " + getProfile(item.seat).title
  }));
  const control = chooser("留存记录", options, sample.id, value => {
    preferences.sample = Number(value);
    update();
  });
  const verdict = bench.assessment(state.seat, sample.id);
  const rows = verdict.changes.map(item => [
    item.title,
    valueLabel(item.left),
    valueLabel(item.right),
    item.equal ? "相同" : "不同"
  ]);
  const adopted = state.reference?.id === sample.id;
  const adopt = button(adopted ? "本席在用参考样" : "采用为参考样", () => {
    bench.adopt(state.seat, sample.id);
    update();
  }, { primary: true, disabled: !verdict.ok || adopted, id: "adopt" });
  return section("样张架", control, sampleSummary(sample),
    table(["字段", "留样", "在席", "相符性"], rows, "采用前核对"),
    verdict.ok ? null : element("p", "constraint", verdict.reasons.join(" / ")),
    adopt
  );
}
