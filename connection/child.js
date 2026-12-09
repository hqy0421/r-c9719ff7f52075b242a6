import { envelope, intentFrom, readWire } from "../contract/wire.js";

export class ChildPort {
  constructor(seat, origin, parent, notify) {
    this.seat = seat;
    this.origin = origin;
    this.parent = parent;
    this.notify = notify;
    this.instance = 0;
    this.phase = "opening";
    this.nextId = 1;
    this.sent = new Map();
    this.receipts = [];
  }

  receive(event) {
    if (event.source !== this.parent || event.origin !== this.origin) return false;
    const message = readWire(event.data, ["bind", "sync", "issue", "ack"]);
    if (!message || message.seat !== this.seat) return false;
    if (message.kind === "bind") {
      if (message.instance < this.instance) return false;
      if (message.instance !== this.instance) {
        this.sent.clear();
        this.receipts = [];
        this.phase = "opening";
        this.nextId = 1;
        this.instance = message.instance;
      }
      this.send(envelope("hello", this.seat, this.instance));
    } else {
      if (message.instance !== this.instance) return false;
      if (message.kind === "sync") this.phase = message.phase;
      if (message.kind === "ack") this.acceptAck(message);
      if (message.kind === "issue") this.dispatch(intentFrom(message));
    }
    this.notify(this.snapshot());
    return true;
  }

  send(packet) {
    this.parent.postMessage(packet, this.origin);
  }

  dispatch(intent) {
    if (!this.sent.has(intent.id)) this.sent.set(intent.id, { ...intent });
    this.send(intent);
  }

  submit(action, value) {
    if (!this.instance || this.phase === "closed") return false;
    // Even numbers belong to host-issued rehearsal steps.
    const id = this.nextId;
    const intent = envelope("intent", this.seat, this.instance, { id, action, value });
    this.nextId += 2;
    this.dispatch(intent);
    this.notify(this.snapshot());
    return true;
  }

  repeat(id) {
    const original = this.sent.get(id);
    if (!original || this.phase === "closed") return false;
    this.send(original);
    return true;
  }

  acceptAck(packet) {
    if (!this.sent.has(packet.id)) return;
    this.receipts.unshift({
      id: packet.id,
      status: packet.status,
      revision: packet.revision
    });
    if (this.receipts.length > 12) this.receipts.pop();
  }

  snapshot() {
    const last = [...this.sent.values()].at(-1);
    return {
      seat: this.seat,
      instance: this.instance,
      phase: this.phase,
      last: last ? { ...last } : null,
      receipts: this.receipts.map(item => ({ ...item }))
    };
  }
}
