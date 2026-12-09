import { actionInfo, actionNames } from "../contract/catalog.js";
import { initialSurface } from "../preview/surface.js";
import { compareSurface } from "../preview/comparison.js";

function copyOrigin(row, field) {
  return {
    serial: row.serial,
    delivery: row.intent.id,
    action: row.intent.action,
    requested: row.intent.value,
    value: row.after[field],
    previous: row.before[field],
    revision: row.revision,
    at: row.at,
    direct: field === row.intent.action
  };
}
export class SurfaceTrail {
  constructor(slot, originals) {
    this.slot = slot;
    this.start = initialSurface(slot.seat, slot.instance);
    this.applied = originals.filter(row =>
      row.intent.seat === slot.seat &&
      row.intent.instance === slot.instance &&
      row.status === "applied"
    ).sort((a, b) => a.revision - b.revision);
    this.chains = new Map(actionNames().map(field => [field, []]));
    for (const row of this.applied) {
      for (const field of row.changed) {
        this.chains.get(field).push(copyOrigin(row, field));
      }
    }
  }

  latestRevision() {
    return this.applied.at(-1)?.revision ?? 0;
  }

  at(revision) {
    if (revision === 0) return { ...this.start };
    const row = this.applied.find(item => item.revision === revision);
    return row ? { ...row.after } : null;
  }

  revisions() {
    return [
      { revision: 0, serial: null, action: null, value: null },
      ...this.applied.map(row => ({
        revision: row.revision,
        serial: row.serial,
        action: row.intent.action,
        value: row.intent.value
      }))
    ];
  }

  origins(revision) {
    const state = this.at(revision);
    if (!state) return [];
    return actionNames().map(field => {
      const record = this.chains.get(field).findLast(row => row.revision <= revision);
      return {
        field,
        title: actionInfo(field).title,
        value: state[field],
        source: record ? { ...record } : null
      };
    });
  }

  between(first, last) {
    const left = this.at(first);
    const right = this.at(last);
    if (!left || !right || last < first) return null;
    const comparison = compareSurface(left, right);
    return comparison.map(item => {
      const changes = this.chains.get(item.field)
        .filter(row => row.revision > first && row.revision <= last);
      return {
        ...item,
        changes: changes.map(row => ({ ...row })),
        returned: changes.length > 0 && item.equal,
        indirect: changes.filter(row => !row.direct).length
      };
    });
  }

  impacts(revision) {
    const row = this.applied.find(item => item.revision === revision);
    if (!row) return null;
    const fields = row.changed.map(field => {
      const subsequent = this.chains.get(field).find(item => item.revision > revision);
      return {
        field,
        previous: row.before[field],
        value: row.after[field],
        nextRevision: subsequent?.revision ?? null,
        nextDelivery: subsequent?.delivery ?? null
      };
    });
    return {
      revision: row.revision,
      serial: row.serial,
      action: row.intent.action,
      fields
    };
  }
}
