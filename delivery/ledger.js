import { sameIntent } from "../contract/wire.js";

export class DeliveryLedger {
  constructor(capacity = 512) {
    this.capacity = capacity;
    this.pages = new Map();
    this.serial = 0;
  }

  begin(slot) {
    this.pages.set(slot.seat, {
      instance: slot.instance,
      originals: new Map(),
      events: [],
      totals: new Map()
    });
  }

  current(seat, instance) {
    const page = this.pages.get(seat);
    return page?.instance === instance ? page : null;
  }

  classify(intent) {
    const page = this.current(intent.seat, intent.instance);
    if (!page) throw new Error("未登记本轮交付");
    const original = page.originals.get(intent.id);
    if (original) {
      return {
        status: sameIntent(original.intent, intent) ? "duplicate" : "collision",
        original: original.serial
      };
    }
    if (page.originals.size >= this.capacity) return { status: "full", original: null };
    return null;
  }

  record(intent, result, clock, settled, original = null) {
    const page = this.current(intent.seat, intent.instance);
    if (!page) throw new Error("交付账页已关闭");
    const row = {
      serial: ++this.serial,
      at: clock(),
      intent: { ...intent },
      status: result.status,
      revision: result.revision,
      changed: [...result.changed],
      original,
      before: { ...result.before },
      after: { ...result.after }
    };
    if (settled) page.originals.set(intent.id, row);
    page.events.push(row);
    if (page.events.length > 80) page.events.shift();
    page.totals.set(row.status, (page.totals.get(row.status) ?? 0) + 1);
    return structuredClone(row);
  }

  originals(seat, instance) {
    const page = this.current(seat, instance);
    if (!page) return [];
    return Array.from(page.originals.values(), row => structuredClone(row));
  }

  recent(seat, instance, status = "all") {
    const page = this.current(seat, instance);
    if (!page) return [];
    return page.events.filter(row => status === "all" || row.status === status)
      .map(row => structuredClone(row)).reverse();
  }

  summary(seat, instance) {
    const page = this.current(seat, instance);
    if (!page) return null;
    const counts = Object.fromEntries(page.totals);
    const total = Object.values(counts).reduce((sum, value) => sum + value, 0);
    return {
      used: page.originals.size,
      capacity: this.capacity,
      available: this.capacity - page.originals.size,
      total,
      counts,
      retained: page.events.length
    };
  }
}
