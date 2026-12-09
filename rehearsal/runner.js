import { envelope } from "../contract/wire.js";
import { matchFields } from "../preview/comparison.js";
import { getProgram } from "./programs.js";

export class RehearsalRunner {
  constructor(clock, issue, deadline = 5000) {
    this.clock = clock;
    this.issue = issue;
    this.deadline = deadline;
    this.nextRun = 1;
    this.nextDelivery = 2;
    this.active = new Map();
    this.history = [];
  }

  eligible(key, slot, surface) {
    const program = getProgram(key);
    return this.checkStart(program, slot, surface);
  }

  checkStart(program, slot, surface) {
    if (!program || !slot || slot.phase !== "ready" || program.seat !== slot.seat) {
      return { ok: false, reasons: ["请接通本排练所属席位"] };
    }
    if (this.active.has(slot.seat)) return { ok: false, reasons: ["本席正在排练"] };
    const matches = matchFields(surface, program.start);
    if (!matches.ok) {
      return {
        ok: false,
        reasons: matches.differences.map(item => item.title + "与起场画面不符")
      };
    }
    return { ok: true, reasons: [] };
  }

  start(key, slot, surface) {
    return this.launch(getProgram(key), slot, surface);
  }

  launch(program, slot, surface) {
    const verdict = this.checkStart(program, slot, surface);
    if (!verdict.ok) return verdict;
    const key = program.key;
    const run = {
      id: this.nextRun++,
      key,
      title: program.title,
      seat: slot.seat,
      instance: slot.instance,
      program,
      index: 0,
      ids: [],
      results: [],
      initial: { ...surface },
      started: this.clock(),
      until: null,
      finished: null,
      state: "running",
      reason: ""
    };
    this.active.set(slot.seat, run);
    this.sendStep(run);
    return { ok: true, id: run.id };
  }

  sendStep(run) {
    const step = run.program.steps[run.index];
    let id = run.ids[step.reuse];
    if (id === undefined) {
      id = this.nextDelivery;
      this.nextDelivery += 2;
    }
    run.ids.push(id);
    run.until = this.clock() + this.deadline;
    const packet = envelope("issue", run.seat, run.instance, {
      id,
      action: step.action,
      value: step.value
    });
    if (!this.issue(packet)) this.finish(run, "stopped", "子页已离席");
  }

  observe(row, surface) {
    const intent = row.intent;
    const run = this.active.get(intent.seat);
    if (!run || run.instance !== intent.instance || run.ids[run.index] !== intent.id) return;
    const step = run.program.steps[run.index];
    if (step.action !== intent.action || step.value !== intent.value) return;
    const matches = matchFields(surface, step.fields);
    const ok = row.status === step.status && matches.ok;
    run.results.push({
      index: run.index,
      title: step.title,
      id: intent.id,
      serial: row.serial,
      expected: step.status,
      status: row.status,
      revision: row.revision,
      at: row.at,
      original: row.original,
      before: { ...row.before },
      after: { ...row.after },
      differences: matches.differences,
      ok
    });
    if (!ok) {
      this.finish(run, "failed", "交付结论或展签画面与该步约定不同");
      return;
    }
    run.index++;
    if (run.index === run.program.steps.length) {
      this.finish(run, "passed", "本场步骤已全部核实");
    } else {
      this.sendStep(run);
    }
  }

  finish(run, state, reason) {
    run.state = state;
    run.reason = reason;
    run.finished = this.clock();
    run.until = null;
    this.active.delete(run.seat);
    this.history.unshift(run);
    if (this.history.length > 16) this.history.pop();
  }

  cancel(seat, reason) {
    const run = this.active.get(seat);
    if (!run) return false;
    this.finish(run, "stopped", reason);
    return true;
  }

  expire() {
    for (const run of this.active.values()) {
      if (this.clock() >= run.until) this.finish(run, "failed", "等候本步回执超时");
    }
  }

  latest(seat) {
    const run = this.active.get(seat) ?? this.history.find(item => item.seat === seat);
    return run ? structuredClone(run) : null;
  }

  completed(seat) {
    return this.history.filter(run => run.seat === seat).map(run => structuredClone(run));
  }
}
