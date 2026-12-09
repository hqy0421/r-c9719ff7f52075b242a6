import assert from "node:assert/strict";
import { test } from "node:test";
import { Workbench } from "../desk/workbench.js";
import { envelope, intentFrom, readWire } from "../contract/wire.js";
import { ChildPort } from "../connection/child.js";
import { CueSheet } from "../rehearsal/cues.js";
import { WalkLibrary } from "../rehearsal/library.js";
import { SurfaceTrail } from "../delivery/trail.js";
import { compareRuns } from "../rehearsal/comparison.js";
import { compareArchived } from "../review/history.js";

const origin = "http://127.0.0.1:4173";
function store() {
  const data = new Map();
  return {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value)
  };
}
function setup({ storage = store() } = {}) {
  let time = 10;
  const bench = new Workbench(origin, { storage, clock: () => time });
  const peers = {};
  for (const seat of ["studio", "guide"]) {
    const out = [];
    const peer = { postMessage: (packet, target) => out.push({ packet, target }) };
    const slot = bench.mount(seat, peer);
    peers[seat] = { peer, out, slot };
    assert.equal(out.at(-1).target, origin);
    const hello = envelope("hello", seat, slot.instance);
    assert.equal(bench.receive({ origin, source: peer, data: hello }).type, "ready");
  }
  function send(seat, id, action, value) {
    const { slot, peer } = peers[seat];
    const packet = envelope("intent", seat, slot.instance, { id, action, value });
    return bench.receive({ origin, source: peer, data: packet });
  }
  function drain(seat) {
    const { out, peer } = peers[seat];
    while (out.length) {
      const { packet } = out.shift();
      if (packet.kind !== "issue") continue;
      bench.receive({ origin, source: peer, data: intentFrom(packet) });
    }
    return bench.runner.latest(seat);
  }
  return { bench, peers, send, drain, advanceTime: value => { time += value; } };
}
test("限定枚举信封，额外展示字段拒收", () => {
  const input = envelope("intent", "studio", 1, { id: 3, action: "focus", value: "tide" });
  assert.deepEqual(readWire(input, ["intent"]), input);
  assert.equal(readWire({ ...input, label: "展签" }, ["intent"]), null);
  assert.equal(readWire({ ...input, value: "unknown-card" }, ["intent"]), null);
});
test("开席辨认真实窗口登记和本机来源", () => {
  const { bench, peers } = setup();
  const { slot, peer } = peers.studio;
  assert.equal(bench.registry.identify(origin, peer).instance, slot.instance);
  assert.equal(bench.registry.identify(origin, {}), null);
  assert.equal(bench.registry.identify("null", peer), null);
  bench.release("studio");
  assert.equal(bench.registry.identify(origin, peer), null);
});
test("讲解席拒收密度修改，另一席正常生效", () => {
  const { bench, send } = setup();
  assert.equal(send("guide", 1, "density", "close").ack.status, "denied");
  assert.equal(send("studio", 1, "density", "close").ack.status, "applied");
  assert.equal(bench.surfaces.read("guide").density, "roomy");
  assert.equal(bench.surfaces.read("studio").density, "close");
});
test("重送和编号冲突保留画面，区分原回执", () => {
  const { bench, send } = setup();
  const first = send("studio", 1, "focus", "tide").row;
  const repeat = send("studio", 1, "focus", "tide").row;
  const conflict = send("studio", 1, "focus", "stone").row;
  assert.equal(repeat.status, "duplicate");
  assert.equal(conflict.status, "collision");
  assert.equal(repeat.original, first.serial);
  assert.equal(conflict.original, first.serial);
  assert.equal(bench.surfaces.read("studio").revision, 1);
});
test("暂停时回执拒收，继续后允许第一次结算", () => {
  const { bench, send } = setup();
  assert.equal(bench.toggle("studio"), true);
  assert.equal(send("studio", 11, "section", "ridge").ack.status, "not-ready");
  assert.equal(bench.surfaces.read("studio").section, "coast");
  assert.equal(bench.toggle("studio"), true);
  assert.equal(send("studio", 11, "section", "ridge").ack.status, "applied");
});
test("换席重设交付页和画面，两席记录独立", () => {
  const { bench, peers, send } = setup();
  send("studio", 1, "section", "ridge");
  send("guide", 1, "section", "coast");
  const old = peers.studio.slot.instance;
  const next = bench.mount("studio", { postMessage() {} });
  assert.ok(next.instance > old);
  assert.equal(bench.registry.identify(origin, peers.studio.peer), null);
  assert.equal(bench.ledger.summary("studio", next.instance).used, 0);
  assert.equal(bench.surfaces.read("studio").section, "coast");
  assert.equal(bench.surfaces.read("guide").revision, 1);
});
test("焦点可见性和解说联动均在业务预览执行", () => {
  const { bench, send } = setup();
  assert.equal(send("studio", 1, "focus", "fern").ack.status, "invisible");
  send("studio", 3, "caption", "detail");
  const fold = send("studio", 5, "panel", "folded").row;
  assert.deepEqual(fold.changed, ["panel", "caption"]);
  assert.equal(fold.after.caption, "brief");
  assert.equal(send("studio", 7, "caption", "detail").ack.status, "panel-closed");
  assert.equal(bench.surfaces.read("studio").revision, 2);
});
test("子页只响应本席控制，重送保留交付编号", () => {
  const out = [];
  const parent = { postMessage: (packet, target) => out.push({ packet, target }) };
  const child = new ChildPort("studio", origin, parent, () => {});
  const bind = envelope("bind", "studio", 2);
  assert.equal(child.receive({ source: parent, origin, data: bind }), true);
  child.submit("focus", "tide");
  child.repeat(1);
  assert.deepEqual(out.map(item => item.packet.kind), ["hello", "intent", "intent"]);
  assert.deepEqual(out[1], out[2]);
});
test("山脊排练走完再封样和采用，刷新可读", () => {
  const storage = store();
  const { bench, drain } = setup({ storage });
  assert.equal(bench.capture("studio").ok, false);
  assert.equal(bench.start("studio", "mounting").ok, true);
  const run = drain("studio");
  assert.equal(run.state, "passed");
  assert.equal(run.results.length, 4);
  const sample = bench.capture("studio");
  assert.ok(sample.ok);
  assert.ok(bench.adopt("studio", sample.id).ok);
  const reloaded = new Workbench(origin, { storage });
  assert.equal(reloaded.shelf.reference("studio").id, sample.id);
  assert.equal(reloaded.shelf.reference("studio").surface.focus, "wind");
  assert.equal(bench.adopt("guide", sample.id).ok, false);
});
test("外观相同的旧样张仍需本席次证据才能采用", () => {
  const { bench, drain } = setup();
  bench.start("studio", "mounting");
  drain("studio");
  const sample = bench.capture("studio");
  bench.toggle("studio");
  assert.equal(bench.assessment("studio", sample.id).ok, false);
  bench.toggle("studio");
  assert.equal(bench.assessment("studio", sample.id).ok, true);
});
test("排练逾时停止，不消费下一步", () => {
  const { bench, advanceTime } = setup();
  assert.equal(bench.start("studio", "mounting").ok, true);
  advanceTime(5000);
  bench.runner.expire();
  assert.equal(bench.runner.latest("studio").state, "failed");
  assert.equal(bench.runner.latest("studio").results.length, 0);
});
test("走台单推演并经子页口执行拒收、联动和原号重送", () => {
  const { bench, drain } = setup();
  const sheet = new CueSheet("guide");
  const first = sheet.insert("density", "close");
  const copy = sheet.echo(first.key);
  assert.equal(sheet.shift(copy.key, -1).ok, false);
  assert.equal(sheet.remove(first.key).ok, false);
  sheet.insert("section", "coast");
  sheet.insert("focus", "tide");
  const surface = bench.surfaces.read("guide");
  const result = sheet.compile(surface);
  assert.equal(result.final.focus, "tide");
  assert.deepEqual(result.program.steps.map(step => step.status), ["denied", "duplicate", "applied", "applied"]);
  assert.ok(bench.runner.launch(result.program, bench.registry.read("guide"), surface).ok);
  const run = drain("guide");
  assert.equal(run.state, "passed");
  assert.equal(run.results[0].id, run.results[1].id);
});
test("沿革说明展区联动和字段回到初态", () => {
  const { bench, peers, send } = setup();
  send("studio", 1, "section", "ridge");
  send("studio", 3, "focus", "wind");
  send("studio", 5, "section", "coast");
  const slot = peers.studio.slot;
  const trail = new SurfaceTrail(slot, bench.ledger.originals("studio", slot.instance));
  assert.equal(trail.origins(1).find(item => item.field === "focus").source.direct, false);
  assert.equal(trail.between(0, 3).find(item => item.field === "section").returned, true);
  assert.equal(trail.impacts(1).fields.find(item => item.field === "focus").nextRevision, 2);
});
test("走台书库留存本席枚举，重载后为新起点推演", () => {
  const storage = store();
  const sheet = new CueSheet("studio");
  sheet.insert("focus", "stone");
  const library = new WalkLibrary(storage, () => 20);
  const result = library.save("studio", " 样单 ", sheet.contents());
  assert.ok(result.ok);
  assert.equal(library.save("studio", "样单", sheet.contents()).ok, false);
  const restored = new WalkLibrary(storage, () => 30);
  assert.equal(restored.open("guide", result.id), null);
  assert.ok(sheet.load(restored.open("studio", result.id).cues).ok);
  assert.equal(restored.list("studio")[0].steps, 1);
  assert.ok(restored.remove("studio", result.id).ok);
  assert.equal(restored.list("studio").length, 0);
});
test("同样讲解走位从新实例重复，可证实两场复现", () => {
  const { bench, peers, drain } = setup();
  assert.ok(bench.advance("studio").ok);
  const first = drain("studio");
  const { peer } = peers.studio;
  const slot = bench.mount("studio", peer);
  bench.receive({ origin, source: peer, data: envelope("hello", "studio", slot.instance) });
  assert.ok(bench.advance("studio").ok);
  const second = drain("studio");
  assert.equal(compareRuns(first, second).reproduced, true);
});
test("复排按原场初态和原走位使用新交付", () => {
  const { bench, peers, send, drain } = setup();
  bench.start("studio", "receipts");
  const first = drain("studio");
  assert.equal(first.state, "passed");
  send("studio", 1, "lighting", "amber");
  assert.equal(bench.replay("studio", first.id).ok, false);
  send("studio", 3, "lighting", "paper");
  assert.ok(bench.replay("studio", first.id).ok);
  const second = drain("studio");
  assert.equal(second.state, "passed");
  assert.equal(second.program.repeatOf, first.id);
  assert.notEqual(first.results[0].id, second.results[0].id);
  assert.equal(second.results[0].id, second.results[1].id);
  assert.equal(peers.studio.slot.instance, second.instance);
});
test("跨宿主页的引证编号偶然相同不会成为同一回执", () => {
  function sample() {
    const { bench, drain } = setup();
    bench.start("studio", "mounting");
    drain("studio");
    return bench.shelf.select(bench.capture("studio").id);
  }
  const left = sample();
  const right = { ...sample(), id: 2 };
  assert.equal(left.witnesses[0].serial, right.witnesses[0].serial);
  assert.equal(compareArchived(left, right).count.shared, 0);
  assert.equal(compareArchived(left, right).count.independent, 4);
});
test("恢复样张整份写回在席画面，登记一次来源且不新增交付实证", () => {
  const { bench, peers, drain, send } = setup();
  bench.start("studio", "mounting");
  drain("studio");
  const captured = bench.capture("studio");
  assert.ok(captured.ok);
  const sample = bench.shelf.select(captured.id);
  send("studio", 101, "section", "coast");
  send("studio", 103, "lighting", "slate");
  const instance = peers.studio.slot.instance;
  assert.equal(bench.ledger.originals("studio", instance).length, 6);

  const result = bench.restore("studio", captured.id);
  assert.ok(result.ok, result.reasons?.join(" / "));
  const restored = bench.surfaces.read("studio");
  for (const field of ["section", "focus", "caption", "panel", "density", "lighting"]) {
    assert.equal(restored[field], sample.surface[field], field + " 应整份回到样张");
  }
  assert.equal(restored.seat, "studio");
  assert.equal(restored.instance, instance);
  assert.equal(restored.revision, 6, "恢复不占用交付修订号");
  assert.equal(bench.ledger.originals("studio", instance).length, 6, "恢复不产生交付账页");
  assert.equal(bench.inspection("studio").ok, true, "本席次原有真实交付仍在");
  assert.ok(bench.adopt("studio", captured.id).ok, "同席次已有真实实证时，恢复后仍可采用");

  const records = bench.restores("studio", instance);
  assert.equal(records.length, 1);
  assert.equal(records[0].sampleId, captured.id);
  assert.equal(records[0].sourceInstance, sample.instance);
  assert.equal(records[0].instance, instance);
  assert.deepEqual(records[0].changed.sort(), ["focus", "lighting", "section"]);
  assert.equal(bench.restore("studio", captured.id).ok, true);
  assert.equal(bench.restores("studio", instance).length, 2, "每次整份成功各记一次恢复");
});
test("新席次恢复旧样张只带回画面，不能仅凭恢复采用参考样", () => {
  const storage = store();
  const first = setup({ storage });
  first.bench.start("studio", "mounting");
  first.drain("studio");
  const captured = first.bench.capture("studio");
  assert.ok(captured.ok);
  assert.ok(first.bench.adopt("studio", captured.id).ok);

  const newOut = [];
  const newPeer = { postMessage: (packet, target) => newOut.push({ packet, target }) };
  const nextSlot = first.bench.mount("studio", newPeer);
  first.bench.receive({ origin, source: newPeer, data: envelope("hello", "studio", nextSlot.instance) });
  assert.equal(first.bench.registry.read("studio").phase, "ready");
  assert.equal(first.bench.ledger.originals("studio", nextSlot.instance).length, 0);

  const result = first.bench.restore("studio", captured.id);
  assert.ok(result.ok, result.reasons?.join(" / "));
  const surface = first.bench.surfaces.read("studio");
  assert.equal(surface.section, "ridge");
  assert.equal(surface.focus, "wind");
  assert.equal(surface.caption, "detail");
  assert.equal(surface.lighting, "amber");
  assert.equal(surface.instance, nextSlot.instance);
  assert.equal(first.bench.ledger.originals("studio", nextSlot.instance).length, 0);
  assert.equal(first.bench.inspection("studio").ok, false);
  const verdict = first.bench.assessment("studio", captured.id);
  assert.equal(verdict.ok, false);
  assert.ok(verdict.reasons.some(reason => reason.includes("封样资格")));
  assert.equal(first.bench.adopt("studio", captured.id).ok, false);
  assert.equal(first.bench.shelf.reference("studio").id, captured.id, "旧参考样不被恢复动作改写");

  const reloaded = new Workbench(origin, { storage });
  assert.equal(reloaded.shelf.reference("studio").id, captured.id);
  assert.equal(reloaded.restores("studio", nextSlot.instance).length, 0, "恢复沿革随当次席次账页");
});
test("席位或合同不符、未接通或样张缺失时恢复不动任何字段", () => {
  const { bench, peers, drain } = setup();
  bench.start("studio", "mounting");
  drain("studio");
  const sample = bench.capture("studio");
  const studioBefore = { ...bench.surfaces.read("studio") };
  const guideBefore = { ...bench.surfaces.read("guide") };

  const crossSeat = bench.restore("guide", sample.id);
  assert.equal(crossSeat.ok, false);
  assert.ok(crossSeat.reasons.join(" / ").includes("席位"));
  assert.deepEqual(bench.surfaces.read("guide"), guideBefore);
  assert.deepEqual(bench.surfaces.read("studio"), studioBefore);

  const crossContract = bench.restore("guide", 999);
  assert.equal(crossContract.ok, false);
  assert.deepEqual(bench.surfaces.read("guide"), guideBefore);

  assert.equal(bench.toggle("studio"), true);
  assert.equal(bench.registry.read("studio").phase, "paused");
  const paused = bench.restore("studio", sample.id);
  assert.equal(paused.ok, false);
  assert.ok(paused.reasons.join(" / ").includes("未接通"));
  assert.deepEqual(bench.surfaces.read("studio"), studioBefore);
  assert.equal(bench.restores("studio", peers.studio.slot.instance).length, 0);

  assert.equal(bench.toggle("studio"), true);
  const missing = bench.restore("studio", 999);
  assert.equal(missing.ok, false);
  assert.deepEqual(bench.surfaces.read("studio"), studioBefore);
  assert.equal(bench.restores("studio", peers.studio.slot.instance).length, 0);
});
