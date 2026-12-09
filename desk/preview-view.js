import { getProfile, capabilityRows } from "../contract/profiles.js";
import { valueLabel } from "../contract/catalog.js";
import { compareSurface, paintModel, surfaceRows } from "../preview/comparison.js";
import { button, element, fold, listRows, phaseLabels, pill, section, table, wrap } from "./elements.js";

function drawCard(card) {
  const item = element("li", card.active ? "tag active" : "tag");
  item.dataset.card = card.id;
  item.append(
    element("span", "category", card.category),
    element("strong", "", card.title)
  );
  if (card.active) item.setAttribute("aria-current", "true");
  return item;
}
export function previewPane(state) {
  const model = paintModel(state.surface);
  if (!model) return section("展签预览", element("p", "empty", "等待子页载入"));
  const canvas = element("article", "canvas " + model.lighting);
  canvas.dataset.revision = String(model.revision);
  canvas.dataset.section = state.surface.section;
  const heading = wrap("header", "canvas-head",
    element("span", "eyebrow", "FIELD COLLECTION"),
    element("h3", "", model.section),
    element("p", "", model.subtitle)
  );
  const cards = element("ul", model.compact ? "tags compact" : "tags");
  for (const card of model.cards) cards.append(drawCard(card));
  canvas.append(heading, cards);
  if (model.panelOpen) {
    const label = element("strong", "", model.selected);
    const note = element("p", "", model.narrative || "解说已收起");
    canvas.append(wrap("aside", "narrative", label, note));
  }
  const facts = surfaceRows(state.surface).map(row => [row.title, row.value]);
  const proof = fold("查看六项画面状态", listRows(facts, ""));
  return section("展签预览", canvas, proof);
}
export function seatControls(state, actions) {
  const profile = getProfile(state.seat);
  const slot = state.slot;
  const phase = slot?.phase ?? "opening";
  const summary = wrap("div", "seat-title",
    element("h2", "", profile.title),
    pill(phaseLabels[phase], phase === "ready" ? "good" : "neutral")
  );
  const permitTable = table(["交付", "权限", "封样实证"], capabilityRows(state.seat).map(row => [
    row.label,
    row.allowed ? "允许" : "拒收",
    row.required ? "需要" : "—"
  ]), "本席能力表");
  return wrap("section", "sheet", summary,
    element("p", "muted", profile.description),
    listRows([
      ["合同", profile.edition],
      ["席次", slot?.instance ?? "未登记"],
      ["本席修订", state.surface?.revision ?? "—"]
    ], ""),
    wrap("div", "commands",
      button(phase === "paused" ? "继续接通" : "暂停席位", actions.toggle, {
        disabled: !["ready", "paused"].includes(phase), id: "toggle"
      }),
      button("换新席次", actions.renew, { id: "renew" }),
      button("下席", actions.release, { disabled: !slot || phase === "closed", id: "release" })
    ),
    fold("能力与封样要求", permitTable)
  );
}
export function referencePane(state) {
  const reference = state.reference;
  if (!reference) return section("在用参考样", element("p", "empty", "采用样张后可在这里核对当前画面。"));
  const diffs = compareSurface(reference.surface, state.surface);
  const matching = diffs.filter(item => item.equal).length;
  const rows = diffs.map(item => [
    item.title,
    valueLabel(item.left),
    valueLabel(item.right),
    item.equal ? "相符" : "已变更"
  ]);
  return section("在用参考样",
    wrap("div", "seat-title",
      element("strong", "", "样张 " + reference.id),
      pill(matching + " / " + diffs.length + " 相符")
    ),
    table(["项目", "参考", "在席", "核对"], rows, "参考样逐项核对")
  );
}
