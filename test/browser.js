import assert from "node:assert/strict";
import { access, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { serve } from "../tools/serve.js";

const candidates = [
  process.env.CHROMIUM_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/usr/bin/chromium",
  "/usr/bin/google-chrome"
].filter(Boolean);
async function browserPath() {
  for (const path of candidates) {
    try {
      await access(path);
      return path;
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
  }
  throw new Error("未找到 Chromium，请设置 CHROMIUM_PATH");
}
const executablePath = await browserPath();
const temporary = resolve(".local");
await mkdir(temporary, { recursive: true });
const profile = await mkdtemp(join(temporary, "chromium-"));
const { server, url } = await serve({ port: 0 });
let context;
try {
  context = await chromium.launchPersistentContext(profile, {
    executablePath,
    headless: true,
    viewport: { width: 1280, height: 900 },
    timeout: 20000,
    env: { ...process.env, TMP: temporary, TEMP: temporary, TMPDIR: temporary }
  });
  await context.addInitScript(() => {
    window.__embedObservation = [];
    window.addEventListener("message", event => {
      if (event.origin !== location.origin || event.data?.channel !== "embed-contract/1") return;
      const { kind, seat, instance, id, action, status, revision, phase } = event.data;
      const owningFrame = [...document.querySelectorAll("iframe")]
        .find(frame => frame.contentWindow === event.source);
      const sender = window !== window.parent && event.source === window.parent ? "host" : owningFrame?.dataset.seat;
      window.__embedObservation.push({
        kind, seat, instance, id, action, status, revision, phase, sender,
        ms: Math.round(performance.now() * 1000) / 1000
      });
    });
  });
  const page = context.pages()[0] ?? await context.newPage();
  const errors = [];
  const badResponses = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("response", response => {
    if (response.url().startsWith(url) && response.status() !== 200) {
      badResponses.push([response.status(), new URL(response.url()).pathname]);
    }
  });
  const active = seat => page.frameLocator("iframe[data-seat=" + seat + "]");
  const button = name => page.locator("[data-control=" + name + "]");
  const childButton = (seat, name) => active(seat).locator("[data-control=" + name + "]");
  async function ready(seat) {
    await active(seat).locator("main[data-phase=ready]").waitFor({ state: "attached" });
  }
  async function receipt(seat, pattern) {
    await active(seat).locator("output").filter({ hasText: pattern }).waitFor();
  }
  async function submit(seat, action, value, pattern) {
    await active(seat).getByLabel("动作", { exact: true }).selectOption(action);
    await active(seat).getByLabel("取值", { exact: true }).selectOption(value);
    await childButton(seat, "send").click();
    await receipt(seat, pattern);
  }
  await page.goto(url, { waitUntil: "networkidle" });
  await ready("studio");
  await ready("guide");
  await button("start").click();
  await page.locator("[data-run-state=passed]").first().waitFor();
  await receipt("studio", /交付 8 .* 已生效 .* 修订 4/);
  assert.equal(await page.locator(".canvas").getAttribute("data-section"), "ridge");
  assert.equal(await page.locator(".canvas .tag.active").getAttribute("data-card"), "wind");
  await button("view-samples").click();
  await button("capture").click();
  await button("adopt").click();
  assert.ok(await page.getByText("本席在用参考样").isVisible());
  await childButton("studio", "repeat").click();
  await receipt("studio", /交付 8 .* 重复交付 .* 修订 4/);
  await button("toggle").click();
  await active("studio").locator("main[data-phase=paused]").waitFor();
  await submit("studio", "density", "close", /交付 1 .* 席位未接通 .* 修订 4/);
  await button("toggle").click();
  await ready("studio");
  await childButton("studio", "repeat").click();
  await receipt("studio", /交付 1 .* 已生效 .* 修订 5/);
  await page.locator(".canvas[data-revision=\"5\"]").waitFor();
  await button("select-guide").click();
  await submit("guide", "lighting", "amber", /交付 1 .* 能力未开放 .* 修订 0/);
  await submit("guide", "focus", "tide", /交付 3 .* 不在当前展区 .* 修订 0/);
  assert.equal(await page.locator(".canvas").getAttribute("data-section"), "field");
  await button("view-cues").click();
  await page.getByLabel("走位动作").selectOption("section");
  await page.getByLabel("送出的值").selectOption("coast");
  await button("cue-add").click();
  await page.getByLabel("走台单名").fill("海岸开场");
  await button("library-save").click();
  await button("cue-start").click();
  await receipt("guide", /交付 10 .* 已生效 .* 修订 1/);
  await page.getByText("本场步骤已全部核实", { exact: true }).waitFor();
  await button("view-trail").click();
  assert.ok(await page.getByRole("table", { name: "状态来源" }).isVisible());

  const observe = frame => frame.evaluate(() => ({
    path: location.pathname + location.search,
    navigation: performance.getEntriesByType("navigation").map(entry => ({
      loadEventEnd: Math.round(entry.loadEventEnd * 1000) / 1000,
      domInteractive: Math.round(entry.domInteractive * 1000) / 1000,
      transferBytes: entry.transferSize
    })),
    resources: performance.getEntriesByType("resource")
      .filter(entry => entry.name.startsWith(location.origin))
      .map(entry => ({
        path: new URL(entry.name).pathname,
        initiator: entry.initiatorType,
        startMs: Math.round(entry.startTime * 1000) / 1000,
        durationMs: Math.round(entry.duration * 1000) / 1000,
        transferBytes: entry.transferSize
      })),
    packets: window.__embedObservation
  }));
  const documents = await Promise.all(page.frames().map(observe));
  const host = documents.find(item => item.path === "/");
  const hello = host.packets.filter(item => item.kind === "hello");
  const hostIntents = host.packets.filter(item => item.kind === "intent");
  const studio = documents.find(item => item.path.endsWith("seat=studio"));
  const guide = documents.find(item => item.path.endsWith("seat=guide"));
  assert.equal(hello.length, 2);
  assert.equal(hostIntents.length, 10);
  assert.ok([...hello, ...hostIntents].every(item => item.sender === item.seat));
  assert.ok([studio, guide].every(doc => doc.packets.every(packet => packet.sender === "host")));
  assert.ok(documents.every(entry => entry.navigation[0].loadEventEnd > 0));
  assert.ok(host.resources.some(entry => entry.path === "/assets/main.js" && entry.transferBytes > 0));
  assert.equal(studio.packets.filter(item => item.kind === "ack").length, 7);
  assert.equal(guide.packets.filter(item => item.kind === "ack").length, 3);
  for (const doc of [studio, guide]) {
    const bound = doc.packets.find(item => item.kind === "bind");
    const readySignal = doc.packets.find(item => item.kind === "sync" && item.phase === "ready");
    assert.ok(bound.ms <= readySignal.ms);
  }
  await page.reload({ waitUntil: "networkidle" });
  await ready("studio");
  await button("view-samples").click();
  assert.ok(await page.getByText("样张 1", { exact: true }).last().isVisible());
  await button("select-guide").click();
  await button("view-cues").click();
  await button("library-open").click();
  assert.ok(await page.getByRole("table", { name: "走台推演" }).isVisible());
  assert.deepEqual(errors, []);
  assert.deepEqual(badResponses, []);
  const report = {
    executablePath,
    browserVersion: context.browser().version(),
    platform: process.platform,
    origin: url,
    capturedAt: new Date().toISOString(),
    hostHelloCount: hello.length,
    hostIntentCount: hostIntents.length,
    studioAckCount: 7,
    guideAckCount: 3,
    documents,
    passed: [
      "两席真实握手与本席回执",
      "四步展陈实际生效并采用样张",
      "重复回执、暂停与继续",
      "讲解范围与展签可见性拒收",
      "现场走台与沿革",
      "样张与走台单刷新复读"
    ],
    errors,
    badResponses
  };
  if (process.env.EMBED_EVIDENCE) {
    await writeFile(process.env.EMBED_EVIDENCE, JSON.stringify(report, null, 2) + "\n");
  }
  console.log(JSON.stringify({
    browser: report.browserVersion, hello: hello.length, intents: hostIntents.length,
    studioAcks: 7, guideAcks: 3, checks: report.passed.length
  }));
} finally {
  try {
    if (context) await context.close();
  } finally {
    await new Promise(resolveClose => server.close(resolveClose));
    await rm(profile, { recursive: true, force: true, maxRetries: 4, retryDelay: 250 });
  }
}
