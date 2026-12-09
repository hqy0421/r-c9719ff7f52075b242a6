import { SeatRegistry } from "../connection/registry.js";
import { SurfaceStore } from "../preview/surface.js";
import { DeliveryLedger } from "../delivery/ledger.js";
import { MessageIntake } from "../delivery/intake.js";
import { RehearsalRunner } from "../rehearsal/runner.js";
import { SampleShelf } from "../review/shelf.js";
import { inspectAdoption, inspectSample, makeSample } from "../review/evidence.js";
import { envelope } from "../contract/wire.js";
import { nextReadingAction } from "../preview/reading.js";
import { replayPlan } from "../rehearsal/replay.js";

export class Workbench {
  constructor(origin, { storage, clock = Date.now } = {}) {
    this.clock = clock;
    this.session = crypto.randomUUID();
    this.registry = new SeatRegistry(origin, clock);
    this.surfaces = new SurfaceStore();
    this.ledger = new DeliveryLedger();
    this.intake = new MessageIntake(this.registry, this.surfaces, this.ledger, clock);
    this.runner = new RehearsalRunner(clock, packet => this.registry.post(packet));
    this.shelf = new SampleShelf(storage);
    this.notices = new Map();
  }

  mount(seat, peer) {
    this.runner.cancel(seat, "原子页已换席");
    const slot = this.registry.open(seat, peer);
    this.surfaces.reset(slot);
    this.ledger.begin(slot);
    this.notices.delete(seat);
    this.registry.post(envelope("bind", seat, slot.instance));
    return slot;
  }

  receive(event) {
    const result = this.intake.receive(event);
    if (result.type === "ready") this.sync(result.slot);
    if (result.type === "receipt") {
      this.registry.post(result.ack);
      const seat = result.row.intent.seat;
      this.runner.observe(result.row, this.surfaces.read(seat));
    }
    return result;
  }

  sync(slot) {
    this.registry.post(envelope("sync", slot.seat, slot.instance, { phase: slot.phase }));
  }

  toggle(seat) {
    const current = this.registry.read(seat);
    if (!current) return false;
    const slot = current.phase === "ready"
      ? this.registry.pause(seat, current.instance)
      : this.registry.resume(seat, current.instance);
    if (!slot) return false;
    if (slot.phase === "paused") this.runner.cancel(seat, "操作员暂停席位");
    this.sync(slot);
    return true;
  }

  release(seat) {
    const slot = this.registry.read(seat);
    if (!slot || slot.phase === "closed") return false;
    this.runner.cancel(seat, "操作员关闭席位");
    this.registry.post(envelope("sync", seat, slot.instance, { phase: "closed" }));
    return Boolean(this.registry.close(seat));
  }

  start(seat, key) {
    const result = this.runner.start(key, this.registry.read(seat), this.surfaces.read(seat));
    this.note(seat, result, "排练已开场");
    return result;
  }

  advance(seat) {
    const surface = this.surfaces.read(seat);
    const choice = nextReadingAction(surface);
    if (!choice) return { ok: false, reasons: ["本展区没有下一签"] };
    const program = {
      seat,
      key: "reading-next",
      title: "讲解走位 · " + choice.title,
      start: { section: surface.section, focus: surface.focus },
      steps: [{
        action: choice.action,
        value: choice.value,
        title: choice.title,
        status: "applied",
        fields: { section: surface.section, focus: choice.value }
      }]
    };
    const result = this.runner.launch(program, this.registry.read(seat), surface);
    this.note(seat, result, "已请本席子页点选下一签");
    return result;
  }

  replay(seat, id) {
    const run = this.runner.completed(seat).find(item => item.id === id);
    const slot = this.registry.read(seat);
    const surface = this.surfaces.read(seat);
    const plan = replayPlan(run, slot, surface, this.runner.active.has(seat));
    const result = plan.ok ? this.runner.launch(plan.program, slot, surface) : plan;
    this.note(seat, result, "已按原单开场");
    return result;
  }

  note(seat, result, success) {
    this.notices.set(seat, {
      ok: result.ok,
      text: result.ok ? success : result.reasons.join(" / ")
    });
  }

  inspection(seat) {
    return inspectSample(this.registry.read(seat), this.surfaces.read(seat), this.ledger);
  }

  capture(seat) {
    const inspection = this.inspection(seat);
    if (!inspection.ok) {
      this.note(seat, inspection, "");
      return inspection;
    }
    const sample = makeSample(
      this.registry.read(seat),
      this.surfaces.read(seat),
      inspection,
      this.shelf.state.next,
      this.clock(),
      this.session
    );
    const result = this.shelf.append(sample);
    this.note(seat, result, "已留存样张 " + sample.id);
    return { ...result, id: result.ok ? sample.id : null };
  }

  assessment(seat, id) {
    return inspectAdoption(
      this.shelf.select(id),
      this.registry.read(seat),
      this.surfaces.read(seat),
      this.inspection(seat)
    );
  }

  adopt(seat, id) {
    const verdict = this.assessment(seat, id);
    const result = this.shelf.adopt(id, verdict);
    this.note(seat, result, "已采用为本席参考样");
    return result;
  }

  snapshot(seat, filter) {
    const slot = this.registry.read(seat);
    const instance = slot?.instance;
    return {
      seat,
      slot,
      surface: this.surfaces.read(seat),
      inspection: this.inspection(seat),
      latest: this.runner.latest(seat),
      completed: this.runner.completed(seat),
      summary: this.ledger.summary(seat, instance),
      events: this.ledger.recent(seat, instance, filter),
      discards: this.intake.counters(),
      reference: this.shelf.reference(seat),
      samples: this.shelf.list(),
      notice: this.notices.get(seat) ?? null
    };
  }
}
