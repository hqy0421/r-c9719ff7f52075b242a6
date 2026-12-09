import { compareSurface, paintModel } from "../preview/comparison.js";
import { getProfile } from "../contract/profiles.js";

export function localSamples(samples, seat, mode) {
  if (mode === "current") return samples.filter(sample => sample.seat === seat);
  if (mode === "others") return samples.filter(sample => sample.seat !== seat);
  return samples;
}
export function sampleCard(sample) {
  const paint = paintModel(sample.surface);
  return {
    id: sample.id,
    seat: getProfile(sample.seat).title,
    title: paint.section + " · " + paint.selected,
    narrative: paint.narrative,
    at: sample.at,
    edition: sample.edition,
    instance: sample.instance,
    revision: sample.surface.revision,
    lighting: paint.lighting,
    witnesses: sample.witnesses.length
  };
}
export function compareArchived(left, right) {
  if (!left || !right || left.id === right.id) return null;
  const count = { independent: 0, shared: 0, different: 0 };
  const fields = compareSurface(left.surface, right.surface);
  const sameInstance = typeof left.session === "string" && left.session === right.session &&
    left.seat === right.seat && left.instance === right.instance;
  const evidence = [];
  for (const field of fields) {
    const a = left.witnesses.find(item => item.action === field.field);
    const b = right.witnesses.find(item => item.action === field.field);
    if (!a && !b) continue;
    const shared = sameInstance && a?.serial === b?.serial;
    const finding = shared ? "shared" : a && b ? "independent" : "different";
    count[finding]++;
    evidence.push({
      title: field.title,
      left: a?.serial ?? null,
      right: b?.serial ?? null,
      finding
    });
  }
  return {
    left: sampleCard(left),
    right: sampleCard(right),
    sameSeat: left.seat === right.seat,
    fields,
    evidence,
    count
  };
}
