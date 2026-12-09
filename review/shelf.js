import { actionNames, allowedValue, sectionInfo } from "../contract/catalog.js";
import { getProfile, isSeat } from "../contract/profiles.js";
import { isCount } from "../contract/wire.js";

const storageKey = "embed-contract.samples.v1";
const limit = 24;
function validSample(sample) {
  if (!sample || !isSeat(sample.seat) || !isCount(sample.id)) return false;
  const profile = getProfile(sample.seat);
  if (sample.edition !== profile.edition || !isCount(sample.instance)) return false;
  if (!Number.isFinite(sample.at) || sample.at < 0) return false;
  if (sample.session !== undefined && (typeof sample.session !== "string" || !/^[0-9a-f-]{36}$/.test(sample.session))) return false;
  const surface = sample.surface;
  if (!surface || surface.seat !== sample.seat || surface.instance !== sample.instance) return false;
  if (!isCount(surface.revision)) return false;
  if (!actionNames().every(action => allowedValue(action, surface[action]))) return false;
  if (!sectionInfo(surface.section).cards.includes(surface.focus)) return false;
  if (!Object.entries(profile.target).every(([key, value]) => surface[key] === value)) return false;
  if (!Array.isArray(sample.witnesses) || sample.witnesses.length !== profile.witnesses.length) return false;
  return profile.witnesses.every(action => sample.witnesses.some(row =>
    row && row.action === action && isCount(row.serial) && isCount(row.delivery) &&
    isCount(row.revision) && row.revision <= surface.revision && allowedValue(action, row.value)
  ));
}
function emptyShelf() {
  return { version: 1, next: 1, samples: [], references: {} };
}
export class SampleShelf {
  constructor(storage) {
    this.storage = storage;
    this.state = emptyShelf();
    this.notice = "";
    this.restore();
  }

  restore() {
    try {
      const raw = this.storage?.getItem(storageKey);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (data.version !== 1 || !Array.isArray(data.samples)) throw new Error();
      const seen = new Set();
      const samples = [];
      for (const sample of data.samples.slice(-limit)) {
        if (!validSample(sample) || seen.has(sample.id)) continue;
        seen.add(sample.id);
        samples.push(sample);
      }
      const references = {};
      for (const sample of samples) {
        if (data.references?.[sample.seat] === sample.id) references[sample.seat] = sample.id;
      }
      const next = Math.max(0, ...seen) + 1;
      this.state = {
        version: 1,
        next: isCount(data.next, next) ? data.next : next,
        samples,
        references
      };
      if (samples.length !== data.samples.length) this.notice = "已跳过无效样张";
    } catch {
      this.state = emptyShelf();
      this.notice = "样张存储无法读取";
    }
  }

  commit(next) {
    try {
      if (this.storage) this.storage.setItem(storageKey, JSON.stringify(next));
    } catch {
      return { ok: false, reasons: ["样张存储没有可用空间"] };
    }
    this.state = next;
    return { ok: true };
  }

  append(sample) {
    if (!validSample(sample) || sample.id !== this.state.next) {
      return { ok: false, reasons: ["样张证据不完整"] };
    }
    const next = structuredClone(this.state);
    if (next.samples.length === limit) {
      const reserved = new Set(Object.values(next.references));
      const index = next.samples.findIndex(item => !reserved.has(item.id));
      if (index < 0) return { ok: false, reasons: ["没有空样位"] };
      next.samples.splice(index, 1);
    }
    next.samples.push(structuredClone(sample));
    next.next++;
    return this.commit(next);
  }

  select(id) {
    const sample = this.state.samples.find(item => item.id === id);
    return sample ? structuredClone(sample) : null;
  }

  reference(seat) {
    return this.select(this.state.references[seat]);
  }

  list() {
    return structuredClone(this.state.samples).reverse();
  }

  adopt(id, verdict) {
    const sample = this.select(id);
    if (!sample) return { ok: false, reasons: ["样张不存在"] };
    if (!verdict.ok) return { ok: false, reasons: [...verdict.reasons] };
    const next = structuredClone(this.state);
    next.references[sample.seat] = sample.id;
    return this.commit(next);
  }
}
