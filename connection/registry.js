import { getProfile, isSeat, seats } from "../contract/profiles.js";

function publicSlot(slot) {
  return {
    seat: slot.seat,
    instance: slot.instance,
    phase: slot.phase,
    edition: slot.edition,
    transitions: slot.transitions,
    changedAt: slot.changedAt
  };
}
export class SeatRegistry {
  constructor(origin, clock) {
    this.origin = new URL(origin).origin;
    this.clock = clock;
    this.sequence = 0;
    this.slots = new Map();
    this.owners = new Map();
  }

  open(seat, peer) {
    if (!isSeat(seat) || !peer) throw new TypeError("开席需要已登记的窗口");
    const owner = this.owners.get(peer);
    if (owner && owner !== seat) throw new Error("窗口已有席位");
    const prior = this.slots.get(seat);
    if (prior) this.owners.delete(prior.peer);
    const slot = {
      seat,
      peer,
      edition: getProfile(seat).edition,
      instance: ++this.sequence,
      phase: "opening",
      transitions: 0,
      changedAt: this.clock()
    };
    this.owners.set(peer, seat);
    this.slots.set(seat, slot);
    return publicSlot(slot);
  }

  identify(origin, peer) {
    if (origin !== this.origin) return null;
    const seat = this.owners.get(peer);
    return seat ? this.read(seat) : null;
  }

  read(seat) {
    const slot = this.slots.get(seat);
    return slot ? publicSlot(slot) : null;
  }

  inventory() {
    return seats().map(seat => this.read(seat)).filter(Boolean);
  }

  transition(seat, instance, from, to) {
    const slot = this.slots.get(seat);
    if (!slot || slot.instance !== instance || slot.phase !== from) return null;
    slot.phase = to;
    slot.transitions++;
    slot.changedAt = this.clock();
    return publicSlot(slot);
  }

  greet(seat, instance) {
    return this.transition(seat, instance, "opening", "ready");
  }

  pause(seat, instance) {
    return this.transition(seat, instance, "ready", "paused");
  }

  resume(seat, instance) {
    return this.transition(seat, instance, "paused", "ready");
  }

  close(seat) {
    const slot = this.slots.get(seat);
    if (!slot || slot.phase === "closed") return null;
    const result = this.transition(seat, slot.instance, slot.phase, "closed");
    this.owners.delete(slot.peer);
    slot.peer = null;
    return result;
  }

  post(packet) {
    const slot = this.slots.get(packet.seat);
    if (!slot || slot.instance !== packet.instance || !slot.peer) return false;
    slot.peer.postMessage(packet, this.origin);
    return true;
  }
}
