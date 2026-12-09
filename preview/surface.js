import { allowedValue, sectionInfo } from "../contract/catalog.js";
import { getProfile } from "../contract/profiles.js";

export function initialSurface(seat, instance) {
  return {
    seat,
    instance,
    revision: 0,
    ...getProfile(seat).start
  };
}
export function evaluateIntent(surface, intent) {
  const { action, value } = intent;
  if (!allowedValue(action, value)) throw new RangeError("展签指令不在词表内");
  if (surface.instance !== intent.instance || surface.seat !== intent.seat) {
    throw new Error("展签属于另一席次");
  }
  const edits = {};
  switch (action) {
    case "section": {
      const section = sectionInfo(value);
      edits.section = value;
      if (!section.cards.includes(surface.focus)) edits.focus = section.cards[0];
      break;
    }
    case "focus":
      if (!sectionInfo(surface.section).cards.includes(value)) {
        return { status: "invisible", next: surface, changed: [] };
      }
      edits.focus = value;
      break;
    case "caption":
      if (surface.panel === "folded" && value === "detail") {
        return { status: "panel-closed", next: surface, changed: [] };
      }
      edits.caption = value;
      break;
    case "panel":
      edits.panel = value;
      if (value === "folded" && surface.caption === "detail") edits.caption = "brief";
      break;
    case "density":
      edits.density = value;
      break;
    case "lighting":
      edits.lighting = value;
      break;
  }
  const changed = Object.keys(edits).filter(key => surface[key] !== edits[key]);
  if (!changed.length) return { status: "unchanged", next: surface, changed };
  const next = { ...surface, ...edits, revision: surface.revision + 1 };
  return { status: "applied", next, changed };
}
export class SurfaceStore {
  constructor() {
    this.surfaces = new Map();
  }

  reset(slot) {
    const surface = initialSurface(slot.seat, slot.instance);
    this.surfaces.set(slot.seat, surface);
    return { ...surface };
  }

  read(seat) {
    const surface = this.surfaces.get(seat);
    return surface ? { ...surface } : null;
  }

  apply(intent) {
    const current = this.surfaces.get(intent.seat);
    const result = evaluateIntent(current, intent);
    if (result.status === "applied") this.surfaces.set(intent.seat, result.next);
    return {
      status: result.status,
      revision: result.next.revision,
      changed: [...result.changed],
      before: { ...current },
      after: { ...result.next }
    };
  }

  // 整份恢复直接替换画面字段；不经过指令评估，也不递增交付修订。
  restore(next) {
    this.surfaces.set(next.seat, { ...next });
    return { ...next };
  }
}
