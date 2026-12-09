import { button, chooser, clockText, element, listRows, section, wrap } from "./elements.js";

function addToLibrary(library, sheet, preferences, update) {
  const name = element("input");
  name.type = "text";
  name.maxLength = 36;
  name.value = preferences.name;
  name.autocomplete = "off";
  name.addEventListener("input", () => { preferences.name = name.value; });
  const save = button("另存本席走台单", () => {
    const result = library.save(sheet.seat, preferences.name, sheet.contents());
    if (result.ok) {
      preferences.selected = result.id;
      preferences.name = "";
    }
    preferences.libraryNotice = result.ok ? "走台单已保存" : result.reason;
    update();
  }, { disabled: !sheet.rows.length, id: "library-save" });
  return wrap("div", "editor-row",
    wrap("label", "choice", element("span", "caption", "走台单名"), name),
    save
  );
}
function storedRows(library, sheet, preferences, update) {
  const entries = library.list(sheet.seat);
  if (!entries.length) return element("p", "empty", "本席尚无留存的走台单。");
  const selected = entries.find(item => item.id === preferences.selected) ?? entries[0];
  const select = chooser("已留存的走台单", entries.map(item => ({
    value: String(item.id),
    title: item.name
  })), selected.id, value => {
    preferences.selected = Number(value);
    preferences.isRemoving = null;
    update();
  });
  const open = button("载入到编单台", () => {
    const record = library.open(sheet.seat, selected.id);
    const result = record && sheet.load(record.cues);
    preferences.libraryNotice = result?.ok ? "已重按本席画面推演" : "留存单已不可用";
    preferences.isRemoving = null;
    update();
  }, { id: "library-open" });
  const ask = button("移除所选留存单", () => {
    preferences.isRemoving = selected.id;
    update();
  }, { id: "library-ask" });
  let instructions = wrap("div", "commands", open, ask);
  if (preferences.isRemoving === selected.id) {
    instructions = wrap("div", "commands",
      element("span", "caption", "移除「" + selected.name + "」？"),
      button("确认移除", () => {
        const result = library.remove(sheet.seat, selected.id);
        preferences.libraryNotice = result.ok ? "已移除留存单" : result.reason;
        preferences.isRemoving = null;
        if (result.ok) preferences.selected = null;
        update();
      }),
      button("取消", () => { preferences.isRemoving = null; update(); })
    );
  }
  return wrap("div", "", select, listRows([
    ["走位数", selected.steps],
    ["保存时间", clockText(selected.savedAt)]
  ], ""), instructions);
}
export function libraryPane(library, sheet, preferences, update) {
  const notice = preferences.libraryNotice || library.notice;
  return section("走台单书库", addToLibrary(library, sheet, preferences, update),
    notice ? element("p", "muted", notice) : null,
    storedRows(library, sheet, preferences, update)
  );
}
