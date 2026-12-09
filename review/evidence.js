import { getProfile } from "../contract/profiles.js";
import { actionInfo, valueLabel } from "../contract/catalog.js";
import { compareSurface, matchFields } from "../preview/comparison.js";

export function witnessList(profile, rows) {
  return profile.witnesses.map(action => {
    const witness = rows.findLast(row => row.intent.action === action && row.status === "applied");
    return {
      action,
      label: actionInfo(action).title,
      serial: witness?.serial ?? null,
      delivery: witness?.intent.id ?? null,
      revision: witness?.revision ?? null,
      value: witness?.intent.value ?? null
    };
  });
}
export function inspectSample(slot, surface, ledger) {
  if (!slot || !surface || slot.instance !== surface.instance) {
    return { ok: false, reasons: ["等待本席画面"], witnesses: [], target: [] };
  }
  const profile = getProfile(slot.seat);
  const rows = ledger.originals(slot.seat, slot.instance);
  const witnesses = witnessList(profile, rows);
  const target = matchFields(surface, profile.target);
  const reasons = [];
  if (slot.phase !== "ready") reasons.push("本席尚未接通");
  for (const item of witnesses) {
    if (item.serial === null) reasons.push("缺少生效交付 · " + item.label);
  }
  for (const item of target.differences) {
    reasons.push(item.title + "应为" + valueLabel(item.expected));
  }
  return {
    ok: reasons.length === 0,
    reasons,
    witnesses,
    target: Object.entries(profile.target).map(([field, expected]) => ({
      field,
      expected,
      actual: surface[field],
      satisfied: surface[field] === expected
    }))
  };
}
export function inspectAdoption(sample, slot, surface, evidence) {
  if (!sample || !slot || !surface) {
    return { ok: false, reasons: ["请选择在席样张"], changes: [] };
  }
  const reasons = [];
  if (sample.seat !== slot.seat || sample.edition !== slot.edition) {
    reasons.push("样张与本席合同不同");
  }
  if (!evidence.ok) reasons.push("当前席次尚未取得封样资格");
  const changes = compareSurface(sample.surface, surface);
  for (const item of changes) {
    if (!item.equal) reasons.push(item.title + "与样张不同");
  }
  return {
    ok: reasons.length === 0,
    reasons,
    changes
  };
}
export function makeSample(slot, surface, inspection, id, at, session) {
  if (!inspection.ok) throw new Error(inspection.reasons.join(" / "));
  return {
    id,
    seat: slot.seat,
    instance: slot.instance,
    edition: slot.edition,
    at,
    session,
    surface: { ...surface },
    witnesses: structuredClone(inspection.witnesses)
  };
}
