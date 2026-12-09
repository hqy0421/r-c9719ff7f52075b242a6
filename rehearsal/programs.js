import { getProfile } from "../contract/profiles.js";
import { actionInfo, valueLabel } from "../contract/catalog.js";

function step(action, value, status, fields, options = {}) {
  return { action, value, status, fields, ...options };
}
function studioProof() {
  return [
    step("section", "ridge", "applied", { section: "ridge", focus: "stone" }),
    step("focus", "wind", "applied", { focus: "wind" }),
    step("caption", "detail", "applied", { caption: "detail" }),
    step("lighting", "amber", "applied", { lighting: "amber" })
  ];
}
function guideProof() {
  return [
    step("section", "coast", "applied", { section: "coast", focus: "shell" }),
    step("focus", "tide", "applied", { focus: "tide" }),
    step("caption", "brief", "applied", { caption: "brief" })
  ];
}
function deliveryPractice() {
  return [
    step("focus", "stone", "applied", { focus: "stone" }),
    step("focus", "stone", "duplicate", { focus: "stone" }, { reuse: 0 }),
    step("focus", "shell", "collision", { focus: "stone" }, { reuse: 0 }),
    step("focus", "shell", "applied", { focus: "shell" })
  ];
}
function readingPractice() {
  return [
    step("panel", "folded", "applied", { panel: "folded", caption: "brief" }),
    step("caption", "detail", "panel-closed", { panel: "folded", caption: "brief" }),
    step("panel", "open", "applied", { panel: "open" }),
    step("caption", "detail", "applied", { caption: "detail" })
  ];
}
function guideLimits() {
  return [
    step("density", "close", "denied", { density: "roomy" }),
    step("focus", "tide", "invisible", { focus: "reed" }),
    step("focus", "clay", "applied", { focus: "clay" }),
    step("lighting", "amber", "denied", { lighting: "paper" })
  ];
}
const programs = {
  mounting: {
    title: "山脊布展",
    purpose: "按山脊展区、风向笔记、全文解说和琥珀光色留取展陈实证。",
    seat: "studio",
    start: { ...getProfile("studio").start },
    steps: studioProof
  },
  tour: {
    title: "海岸讲解",
    purpose: "从平原转入海岸，选定潮汐展签并缩为摘要。",
    seat: "guide",
    start: { ...getProfile("guide").start },
    steps: guideProof
  },
  receipts: {
    title: "交付号复核",
    purpose: "先重送同一条选签，再用本席的另一个枚举值核对编号冲突。",
    seat: "studio",
    start: { section: "coast", focus: "shell" },
    steps: deliveryPractice
  },
  reading: {
    title: "讲解板开合",
    purpose: "合板期间保留摘要，再开板恢复全文。",
    seat: "studio",
    start: { panel: "open", caption: "brief" },
    steps: readingPractice
  },
  limits: {
    title: "讲解席范围",
    purpose: "确认不可用编排能力和非本区展签均保留原画面。",
    seat: "guide",
    start: { ...getProfile("guide").start },
    steps: guideLimits
  }
};
export function programList(seat) {
  return Object.entries(programs)
    .filter(([, entry]) => entry.seat === seat)
    .map(([key, entry]) => ({ key, title: entry.title, purpose: entry.purpose }));
}
export function getProgram(key) {
  if (!Object.hasOwn(programs, key)) return null;
  const entry = programs[key];
  return {
    key,
    seat: entry.seat,
    title: entry.title,
    purpose: entry.purpose,
    start: { ...entry.start },
    steps: entry.steps().map(item => ({
      ...item,
      title: actionInfo(item.action).title + " · " + valueLabel(item.value)
    }))
  };
}
