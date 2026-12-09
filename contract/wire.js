import { isSeat } from "./profiles.js";
import { allowedValue } from "./catalog.js";

export const channel = "embed-contract/1";
const kinds = {
  bind: ["channel", "kind", "seat", "instance"],
  hello: ["channel", "kind", "seat", "instance"],
  intent: ["channel", "kind", "seat", "instance", "id", "action", "value"],
  issue: ["channel", "kind", "seat", "instance", "id", "action", "value"],
  sync: ["channel", "kind", "seat", "instance", "phase"],
  ack: ["channel", "kind", "seat", "instance", "id", "status", "revision"]
};
export const phases = ["opening", "ready", "paused", "closed"];
export const deliveryStatuses = [
  "applied",
  "unchanged",
  "invisible",
  "panel-closed",
  "denied",
  "collision",
  "duplicate",
  "not-ready",
  "full"
];
export function isCount(value, minimum = 1) {
  return Number.isSafeInteger(value) && value >= minimum;
}
export function exactFields(record, fields) {
  if (record === null || typeof record !== "object" || Array.isArray(record)) {
    return false;
  }
  const keys = Object.keys(record);
  return keys.length === fields.length && fields.every(key => Object.hasOwn(record, key));
}
export function readWire(record, accepted) {
  if (record === null || typeof record !== "object") return null;
  if (!accepted.includes(record.kind) || record.channel !== channel) return null;
  if (!Object.hasOwn(kinds, record.kind)) return null;
  if (!exactFields(record, kinds[record.kind])) return null;
  if (!isSeat(record.seat) || !isCount(record.instance)) return null;
  switch (record.kind) {
    case "issue":
    case "intent":
      if (!isCount(record.id) || !allowedValue(record.action, record.value)) return null;
      break;
    case "ack":
      if (!isCount(record.id) || !isCount(record.revision, 0)) return null;
      if (!deliveryStatuses.includes(record.status)) return null;
      break;
    case "sync":
      if (!phases.includes(record.phase)) return null;
      break;
  }
  return { ...record };
}
export function envelope(kind, seat, instance, fields = {}) {
  const packet = { channel, kind, seat, instance, ...fields };
  const valid = readWire(packet, [kind]);
  if (!valid) throw new TypeError("不完整的契约消息");
  return valid;
}
export function sameIntent(left, right) {
  return left.seat === right.seat &&
    left.instance === right.instance &&
    left.id === right.id &&
    left.action === right.action &&
    left.value === right.value;
}
export function issueFrom(intent) {
  const { seat, instance, id, action, value } = intent;
  return envelope("issue", seat, instance, { id, action, value });
}
export function intentFrom(issue) {
  const { seat, instance, id, action, value } = issue;
  return envelope("intent", seat, instance, { id, action, value });
}
