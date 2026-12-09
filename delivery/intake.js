import { permits } from "../contract/profiles.js";
import { envelope, readWire } from "../contract/wire.js";

function stationary(surface, status) {
  return {
    status,
    revision: surface.revision,
    changed: [],
    before: surface,
    after: surface
  };
}
export class MessageIntake {
  constructor(registry, surfaces, ledger, clock) {
    this.registry = registry;
    this.surfaces = surfaces;
    this.ledger = ledger;
    this.clock = clock;
    this.discards = new Map();
  }

  discard(reason) {
    this.discards.set(reason, (this.discards.get(reason) ?? 0) + 1);
    return { type: "discard", reason };
  }

  counters() {
    return Object.fromEntries(this.discards);
  }

  receive(event) {
    const slot = this.registry.identify(event.origin, event.source);
    if (!slot) return this.discard("unassigned");
    const message = readWire(event.data, ["hello", "intent"]);
    if (!message) return this.discard("schema");
    if (message.seat !== slot.seat || message.instance !== slot.instance) {
      return this.discard("assignment");
    }
    if (message.kind === "hello") {
      const ready = this.registry.greet(slot.seat, slot.instance);
      if (!ready) return this.discard("phase");
      return { type: "ready", slot: ready };
    }
    const row = this.deliver(slot, message);
    const ack = envelope("ack", slot.seat, slot.instance, {
      id: message.id,
      status: row.status,
      revision: row.revision
    });
    return { type: "receipt", row, ack };
  }

  deliver(slot, intent) {
    const surface = this.surfaces.read(slot.seat);
    if (slot.phase !== "ready") {
      return this.ledger.record(intent, stationary(surface, "not-ready"), this.clock, false);
    }
    const classification = this.ledger.classify(intent);
    if (classification) {
      const result = stationary(surface, classification.status);
      return this.ledger.record(intent, result, this.clock, false, classification.original);
    }
    if (!permits(slot.seat, intent.action)) {
      return this.ledger.record(intent, stationary(surface, "denied"), this.clock, true);
    }
    const result = this.surfaces.apply(intent);
    return this.ledger.record(intent, result, this.clock, true);
  }
}
