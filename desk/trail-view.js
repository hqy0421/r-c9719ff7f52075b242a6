import { SurfaceTrail } from "../delivery/trail.js";
import { actionInfo, valueLabel } from "../contract/catalog.js";
import { getProfile } from "../contract/profiles.js";
import { chooser, clockText, element, fold, listRows, section, table, wrap } from "./elements.js";

function revisionName(row) {
  if (row.revision === 0) return "开席画面";
  return "修订 " + row.revision + " · " + actionInfo(row.action).title;
}
function revisionSelect(title, options, selected, change) {
  return chooser(title, options.map(row => ({
    value: String(row.revision),
    title: revisionName(row)
  })), selected, value => change(Number(value)));
}
function originTable(trail, revision) {
  const rows = trail.origins(revision).map(item => {
    const source = item.source;
    if (!source) return [item.title, valueLabel(item.value), "开席初态", "—"];
    const direct = source.direct ? "直接设置" : actionInfo(source.action).title + "联动";
    return [
      item.title,
      valueLabel(item.value),
      "交付 " + source.delivery,
      direct
    ];
  });
  return table(["画面字段", "当时值", "最后依据", "作用"], rows, "状态来源");
}
function lifetime(trail, revision) {
  const details = trail.impacts(revision);
  if (!details) return element("p", "empty", "开席初态由本席合同给出。");
  const records = details.fields.map(field => [
    actionInfo(field.field).title,
    valueLabel(field.previous),
    valueLabel(field.value),
    field.nextRevision === null ? "仍在用" : "在修订 " + field.nextRevision + " 被取代"
  ]);
  return table(["影响项", "交付前", "交付后", "持续期"], records, "交付影响");
}
function changesIn(interval) {
  const relevant = interval.filter(row => row.changes.length);
  if (!relevant.length) return element("p", "empty", "区间内没有画面变更。");
  const groups = relevant.map(item => {
    const description = item.returned ? "中途变化后回到原值" : valueLabel(item.left) + " → " + valueLabel(item.right);
    const changes = item.changes.map(change => [
      "修订 " + change.revision,
      valueLabel(change.previous) + " → " + valueLabel(change.value) +
        " · " + (change.direct ? "直接设置" : "联动")
    ]);
    return fold(item.title + " · " + description, listRows(changes, ""));
  });
  return wrap("div", "changes", ...groups);
}
function restoreSourcePanel(restores) {
  if (!restores?.length) return null;
  const rows = restores.map(item => [
    clockText(item.at),
    "样张 " + item.sampleId + "（留样修订 " + item.sourceRevision + "）",
    getProfile(item.seat).title,
    "席次 " + item.sourceInstance + " → 本席席次 " + item.instance,
    item.changed.length
      ? item.changed.map(field => actionInfo(field)?.title ?? field).join("、")
      : "画面已与样张一致"
  ]);
  return fold("恢复来源 · 整份恢复一次一记",
    table(["恢复时间", "来源样张", "来源席位", "留样席次 → 在席席次", "整份写回字段"], rows, "恢复来源"),
    true
  );
}
export function trailPane(state, pref, bench, update) {
  if (!state.slot) return section("画面沿革", element("p", "empty", "等待开席"));
  const rows = bench.ledger.originals(state.seat, state.slot.instance);
  const trail = new SurfaceTrail(state.slot, rows);
  const revisions = trail.revisions();
  const latest = trail.latestRevision();
  const last = Math.min(pref.last ?? latest, latest);
  const first = Math.min(pref.first, last);
  const selectFirst = revisionSelect("对照起点", revisions.filter(row => row.revision <= last), first, value => {
    pref.first = value;
    update();
  });
  const selectLast = revisionSelect("查阅画面", revisions, last, value => {
    pref.last = value === latest ? null : value;
    pref.first = Math.min(value, pref.first);
    update();
  });
  return section("画面沿革",
    wrap("div", "editor-row", selectFirst, selectLast),
    originTable(trail, last),
    restoreSourcePanel(state.restores),
    fold("这次交付影响了哪些字段", lifetime(trail, last), true),
    fold("两次修订间的变化", changesIn(trail.between(first, last)), true)
  );
}
