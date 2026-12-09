import { actionInfo, actionNames, valueLabel } from "../contract/catalog.js";
import { permits } from "../contract/profiles.js";
import { button, chooser, element, fold, listRows, menuActions, outcome, section, table, wrap } from "./elements.js";

function editBar(sheet, pref, update) {
  const actions = actionNames().map(action => ({
    value: action,
    title: actionInfo(action).title + (permits(sheet.seat, action) ? "" : "（拒收对照）")
  }));
  const chooseAction = chooser("走位动作", actions, pref.action, action => {
    pref.action = action;
    pref.value = actionInfo(action).values[0];
    update();
  });
  const chooseValue = chooser("送出的值", menuActions(pref.action, actionInfo(pref.action).values), pref.value,
    value => { pref.value = value; });
  const add = button("追加走位", () => {
    const result = sheet.insert(pref.action, pref.value);
    pref.message = result.ok ? "" : result.reason;
    update();
  }, { disabled: !sheet.inspect().remaining, id: "cue-add" });
  return wrap("div", "editor-row", chooseAction, chooseValue, add);
}
function editControl(label, action, pref, update, disabled) {
  return button(label, () => {
    const result = action();
    pref.message = result.ok ? "" : result.reason;
    update();
  }, { disabled });
}
function cueList(sheet, pref, update) {
  const { rows, remaining } = sheet.inspect();
  if (!rows.length) return element("p", "empty", "用枚举动作编一份本席走台单。");
  const list = element("ol", "cue-list");
  for (const [index, row] of rows.entries()) {
    const position = rows.findIndex(item => item.key === row.parent);
    const title = position < 0 ? row.title : row.title + " · 重送第 " + (position + 1) + " 步";
    const controls = wrap("div", "small-commands",
      editControl("上移", () => sheet.shift(row.key, -1), pref, update, index === 0),
      editControl("下移", () => sheet.shift(row.key, 1), pref, update, index === rows.length - 1),
      editControl("插入重送", () => sheet.echo(row.key), pref, update, !remaining),
      editControl("移除", () => sheet.remove(row.key), pref, update, sheet.dependents(row.key).length > 0)
    );
    list.append(wrap("li", "", element("strong", "", title), controls));
  }
  return list;
}
function forecast(compiled) {
  if (!compiled.ok) return element("p", "constraint", compiled.reason);
  const rows = compiled.program.steps.map((step, index) => [
    index + 1,
    step.title,
    outcome(step.status),
    step.predictedRevision,
    step.edits.map(key => actionInfo(key).title).join("、") || "保持"
  ]);
  const edits = compiled.differences.map(item => [
    item.title,
    valueLabel(item.left) + " → " + valueLabel(item.right)
  ]);
  return wrap("div", "",
    table(["步", "交付", "预计回执", "修订", "画面变更"], rows, "走台推演"),
    fold("终场与起场的差异", listRows(edits, "终场回到起场画面。"))
  );
}
export function cuePane(state, sheet, pref, bench, update) {
  const compiled = sheet.compile(state.surface);
  const active = bench.runner.active.has(state.seat);
  const start = button("按单发件", () => {
    const latest = sheet.compile(bench.surfaces.read(state.seat));
    if (!latest.ok) {
      pref.message = latest.reason;
    } else {
      const result = bench.runner.launch(latest.program, bench.registry.read(state.seat), bench.surfaces.read(state.seat));
      pref.message = result.ok ? "已交由本席子页逐步发送" : result.reasons.join(" / ");
    }
    update();
  }, { primary: true, disabled: !compiled.ok || active || state.slot?.phase !== "ready", id: "cue-start" });
  const finish = state.latest?.key === "desk-sheet" ? state.latest : null;
  const actual = finish && wrap("div", "run",
    element("strong", "", finish.title),
    element("p", "", finish.reason || "等待本步回执"),
    table(["步", "交付号", "回执", "修订"], finish.results.map(row => [
      row.index + 1, row.id, outcome(row.status), row.revision
    ]), "现场走台结果")
  );
  return section("现场走台单",
    editBar(sheet, pref, update),
    cueList(sheet, pref, update),
    pref.message ? element("p", "constraint", pref.message) : null,
    forecast(compiled),
    wrap("div", "commands", start,
      button("清空走台单", () => {
        sheet.clear();
        pref.message = "";
        update();
      }, { disabled: !sheet.rows.length })
    ),
    actual
  );
}
