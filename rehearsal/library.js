import { exactFields, isCount } from "../contract/wire.js";
import { allowedValue } from "../contract/catalog.js";
import { isSeat } from "../contract/profiles.js";

const key = "embed-contract.walk-library.v1";
const maxRecords = 18;

export function cleanCues(rows) {
  if (!Array.isArray(rows) || !rows.length || rows.length > 16) return null;
  const seen = new Map();
  const result = [];
  for (const source of rows) {
    if (!exactFields(source, ["key", "action", "value", "parent"])) return null;
    const { key, action, value, parent } = source;
    if (!isCount(key) || key > 1000000 || seen.has(key) || !allowedValue(action, value)) return null;
    if (parent !== null) {
      const first = seen.get(parent);
      if (!first || first.parent !== null || first.action !== action || first.value !== value) return null;
    }
    const row = { key, action, value, parent };
    seen.set(key, row);
    result.push(row);
  }
  return result;
}
function cleanRecord(record) {
  if (!exactFields(record, ["id", "seat", "name", "cues", "at"])) return null;
  const { id, seat, name, cues, at } = record;
  if (!isCount(id) || id > 1000000 || !isSeat(seat)) return null;
  if (typeof name !== "string" || !name.trim() || name !== name.trim() || name.length > 36) return null;
  if (!Number.isFinite(at) || at < 0) return null;
  const entries = cleanCues(cues);
  return entries ? { id, seat, name, cues: entries, at } : null;
}
function fail(text) {
  return { ok: false, reason: text };
}
export class WalkLibrary {
  constructor(storage, clock) {
    this.storage = storage;
    this.clock = clock;
    this.rows = [];
    this.next = 1;
    this.notice = "";
    this.restore();
  }

  restore() {
    try {
      const raw = this.storage?.getItem(key);
      if (!raw) return;
      const archive = JSON.parse(raw);
      if (archive.version !== 1 || !Array.isArray(archive.rows)) throw new Error();
      const seen = new Set();
      for (const record of archive.rows.slice(-maxRecords)) {
        const clean = cleanRecord(record);
        if (!clean || seen.has(clean.id)) continue;
        seen.add(clean.id);
        this.rows.push(clean);
      }
      if (archive.rows.length !== this.rows.length) this.notice = "已略过无法读取的走台单";
      const minimum = Math.max(0, ...seen) + 1;
      this.next = isCount(archive.next, minimum) && archive.next <= 1000000 ? archive.next : minimum;
    } catch {
      this.notice = "无法读取走台单书库";
    }
  }

  persist(rows, next) {
    try {
      this.storage?.setItem(key, JSON.stringify({ version: 1, rows, next }));
    } catch {
      return fail("走台单未写入本机存储");
    }
    this.rows = rows;
    this.next = next;
    return { ok: true };
  }

  save(seat, rawName, cues) {
    const name = rawName.trim();
    const record = cleanRecord({
      id: this.next,
      name,
      seat,
      cues,
      at: this.clock()
    });
    if (!record) return fail("请填写单名并保留有效的走位");
    if (this.rows.length >= maxRecords) return fail("走台单书库已满，请移除不用的单");
    if (this.rows.some(item => item.seat === seat && item.name === name)) {
      return fail("本席已有同名走台单");
    }
    const committed = this.persist([...this.rows, record], this.next + 1);
    return committed.ok ? { ok: true, id: record.id } : committed;
  }

  list(seat) {
    return this.rows.filter(record => record.seat === seat).map(record => ({
      id: record.id,
      name: record.name,
      steps: record.cues.length,
      savedAt: record.at
    })).reverse();
  }

  open(seat, id) {
    const record = this.rows.find(item => item.seat === seat && item.id === id);
    return record ? structuredClone(record) : null;
  }

  remove(seat, id) {
    const retained = this.rows.filter(record => record.seat !== seat || record.id !== id);
    if (retained.length === this.rows.length) return fail("本席无该走台单");
    return this.persist(retained, this.next);
  }
}
