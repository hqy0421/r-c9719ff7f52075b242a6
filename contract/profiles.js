import { actionInfo, actionNames } from "./catalog.js";

const profiles = {
  studio: {
    title: "展陈台",
    edition: "exhibit.1",
    description: "编排展区和展签，确认展陈样张。",
    actions: ["section", "focus", "caption", "panel", "density", "lighting"],
    witnesses: ["section", "focus", "caption", "lighting"],
    target: { panel: "open", caption: "detail" },
    start: {
      section: "coast",
      focus: "shell",
      caption: "brief",
      panel: "open",
      density: "roomy",
      lighting: "paper"
    }
  },
  guide: {
    title: "讲解席",
    edition: "tour.1",
    description: "跟随展区点选展签，确认讲解起点。",
    actions: ["section", "focus", "caption", "panel"],
    witnesses: ["section", "focus", "caption"],
    target: { panel: "open", caption: "brief" },
    start: {
      section: "field",
      focus: "reed",
      caption: "detail",
      panel: "open",
      density: "roomy",
      lighting: "paper"
    }
  }
};
export function seats() {
  return Object.keys(profiles);
}
export function isSeat(name) {
  return typeof name === "string" && Object.hasOwn(profiles, name);
}
export function getProfile(seat) {
  if (!isSeat(seat)) throw new RangeError("未登记的席位");
  return structuredClone(profiles[seat]);
}
export function permits(seat, action) {
  return isSeat(seat) && profiles[seat].actions.includes(action);
}
export function capabilityRows(seat) {
  const profile = getProfile(seat);
  return actionNames().map(action => {
    const details = actionInfo(action);
    return {
      action,
      label: details.title,
      group: details.group,
      allowed: profile.actions.includes(action),
      required: profile.witnesses.includes(action),
      values: details.values.length
    };
  });
}
