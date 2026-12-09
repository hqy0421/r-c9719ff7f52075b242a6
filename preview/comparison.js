import { actionNames, actionInfo, sectionInfo, cardInfo, valueLabel } from "../contract/catalog.js";

export function compareSurface(left, right) {
  if (!left || !right) return [];
  return actionNames().map(action => {
    const { title, field } = actionInfo(action);
    return {
      field,
      title,
      left: left[field],
      right: right[field],
      equal: left[field] === right[field]
    };
  });
}
export function paintModel(surface) {
  if (!surface) return null;
  const section = sectionInfo(surface.section);
  const cards = section.cards.map((id, index) => {
    const card = cardInfo(id);
    return {
      id,
      ordinal: index + 1,
      title: card.title,
      category: card.category,
      body: card.body,
      active: surface.focus === id
    };
  });
  const selected = cards.find(card => card.active);
  let narrative = "";
  if (surface.panel === "open" && surface.caption !== "hidden") {
    narrative = surface.caption === "detail" ? selected.body : selected.category;
  }
  return {
    section: section.title,
    subtitle: section.subtitle,
    accent: section.accent,
    cards,
    selected: selected.title,
    narrative,
    panelOpen: surface.panel === "open",
    compact: surface.density === "close",
    lighting: surface.lighting,
    revision: surface.revision
  };
}
export function surfaceRows(surface) {
  return actionNames().map(action => {
    const { title, field } = actionInfo(action);
    return { title, field, raw: surface[field], value: valueLabel(surface[field]) };
  });
}
export function matchFields(surface, fields) {
  if (!surface) return { ok: false, differences: [{ field: "surface" }] };
  const differences = [];
  for (const [field, expected] of Object.entries(fields)) {
    if (surface[field] === expected) continue;
    differences.push({
      field,
      title: actionInfo(field)?.title ?? field,
      actual: surface[field],
      expected
    });
  }
  return { ok: differences.length === 0, differences };
}
