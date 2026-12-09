import { actionInfo, valueLabel } from "../contract/catalog.js";
import { permits } from "../contract/profiles.js";
import { envelope } from "../contract/wire.js";
import { evaluateIntent } from "../preview/surface.js";
import { compareSurface } from "../preview/comparison.js";
import { cleanCues } from "./library.js";

const cueLimit = 16;
function describeCue(cue) {
  return actionInfo(cue.action).title + " · " + valueLabel(cue.value);
}
export class CueSheet {
  constructor(seat) {
    this.seat = seat;
    this.rows = [];
    this.next = 1;
    this.version = 0;
  }

  inspect() {
    return {
      seat: this.seat,
      remaining: cueLimit - this.rows.length,
      version: this.version,
      rows: this.rows.map(row => ({
        ...row,
        title: describeCue(row),
        allowed: permits(this.seat, row.action)
      }))
    };
  }

  insert(action, value, after = null) {
    const info = actionInfo(action);
    if (!info?.values.includes(value)) return { ok: false, reason: "动作取值未登记" };
    if (this.rows.length >= cueLimit) return { ok: false, reason: "单场至多十六个走位" };
    const index = after === null ? this.rows.length : this.rows.findIndex(row => row.key === after) + 1;
    if (after !== null && index === 0) return { ok: false, reason: "未找到插入点" };
    const cue = { key: this.next++, action, value, parent: null };
    this.rows.splice(index, 0, cue);
    this.version++;
    return { ok: true, key: cue.key };
  }

  echo(key) {
    const source = this.rows.find(row => row.key === key);
    if (!source) return { ok: false, reason: "原走位已移走" };
    const result = this.insert(source.action, source.value, key);
    if (!result.ok) return result;
    const row = this.rows.find(item => item.key === result.key);
    row.parent = source.parent ?? source.key;
    return result;
  }

  dependents(key) {
    return this.rows.filter(row => row.parent === key).map(row => row.key);
  }

  remove(key) {
    const index = this.rows.findIndex(row => row.key === key);
    if (index < 0) return { ok: false, reason: "未找到此走位" };
    if (this.dependents(key).length) return { ok: false, reason: "先移除引用该走位的重送项" };
    this.rows.splice(index, 1);
    this.version++;
    return { ok: true };
  }

  shift(key, direction) {
    if (![1, -1].includes(direction)) return { ok: false, reason: "仅支持相邻移动" };
    const index = this.rows.findIndex(row => row.key === key);
    const destination = index + direction;
    if (index < 0 || destination < 0 || destination >= this.rows.length) {
      return { ok: false, reason: "已在边缘" };
    }
    const next = [...this.rows];
    [next[index], next[destination]] = [next[destination], next[index]];
    const seen = new Set();
    for (const cue of next) {
      if (cue.parent !== null && !seen.has(cue.parent)) {
        return { ok: false, reason: "重送必须在原走位之后" };
      }
      seen.add(cue.key);
    }
    this.rows = next;
    this.version++;
    return { ok: true };
  }

  clear() {
    this.rows = [];
    this.version++;
  }

  contents() {
    return this.rows.map(row => ({ ...row }));
  }

  load(rows) {
    const valid = cleanCues(rows);
    if (!valid) return { ok: false, reason: "走台单不能载入" };
    this.rows = valid;
    this.next = Math.max(...valid.map(row => row.key)) + 1;
    this.version++;
    return { ok: true };
  }

  compile(surface) {
    if (!surface || this.seat !== surface.seat) return { ok: false, reason: "场单没有本席起点" };
    if (!this.rows.length) return { ok: false, reason: "请先编入走位" };
    let current = { ...surface };
    const start = {};
    for (const field of compareSurface(surface, surface)) start[field.field] = field.left;
    const positions = new Map();
    const steps = [];
    for (const cue of this.rows) {
      const intent = envelope("intent", this.seat, surface.instance, {
        id: cue.parent ?? cue.key,
        action: cue.action,
        value: cue.value
      });
      let result;
      if (cue.parent !== null) {
        result = { status: "duplicate", next: current, changed: [] };
      } else if (!permits(this.seat, cue.action)) {
        result = { status: "denied", next: current, changed: [] };
      } else {
        result = evaluateIntent(current, intent);
      }
      const fields = Object.fromEntries(Object.keys(start).map(key => [key, result.next[key]]));
      const step = {
        action: cue.action,
        value: cue.value,
        title: describeCue(cue),
        status: result.status,
        fields,
        edits: [...result.changed],
        predictedRevision: result.next.revision
      };
      if (cue.parent !== null) step.reuse = positions.get(cue.parent);
      positions.set(cue.key, steps.length);
      steps.push(step);
      current = result.next;
    }
    return {
      ok: true,
      program: {
        seat: this.seat,
        key: "desk-sheet",
        title: "现场走台单 " + this.version,
        start,
        steps
      },
      final: { ...current },
      differences: compareSurface(surface, current).filter(row => !row.equal)
    };
  }
}
