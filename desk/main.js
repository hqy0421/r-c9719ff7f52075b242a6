import { seats, getProfile } from "../contract/profiles.js";
import { programList } from "../rehearsal/programs.js";
import { Workbench } from "./workbench.js";
import { CueSheet } from "../rehearsal/cues.js";
import { cuePane } from "./cue-view.js";
import { trailPane } from "./trail-view.js";
import { comparisonPane } from "./comparison-view.js";
import { walkPane } from "./walk-view.js";
import { replayPane } from "./replay-view.js";
import { archivePane } from "./sample-history-view.js";
import { WalkLibrary } from "../rehearsal/library.js";
import { libraryPane } from "./library-view.js";
import { button, element, phaseLabels, wrap } from "./elements.js";
import { previewPane, referencePane, seatControls } from "./preview-view.js";
import { receiptPane } from "./delivery-view.js";
import { rehearsalPane } from "./rehearsal-view.js";
import { capturePane, shelfPane } from "./review-view.js";

function pageStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
const storage = pageStorage();
const bench = new Workbench(location.origin, { storage });
const library = new WalkLibrary(storage, Date.now);
const seatNav = document.querySelector("#seat-nav");
const commands = document.querySelector("#seat-controls");
const frames = document.querySelector("#frames");
const preview = document.querySelector("#preview");
const work = document.querySelector("#workspace");
const workNav = document.querySelector("#work-nav");
const message = document.querySelector("#notice");
const preferences = new Map();
const mounts = new Map();
const navigation = new Map();
const tabs = new Map();
const views = [
  ["rehearsal", "排练"],
  ["cues", "编单"],
  ["receipts", "回执"],
  ["trail", "沿革"],
  ["compare", "对照"],
  ["samples", "封样与采用"]
];
let active = "studio";
let view = "rehearsal";
let scheduled = false;

function refreshSoon() {
  if (scheduled) return;
  scheduled = true;
  requestAnimationFrame(() => {
    scheduled = false;
    refresh();
  });
}
function mountFrame(seat) {
  const prior = mounts.get(seat);
  const frame = element("iframe", "instrument");
  frame.title = getProfile(seat).title + "的合成发件口";
  frame.dataset.seat = seat;
  frame.hidden = active !== seat;
  frame.src = "./child.html?seat=" + encodeURIComponent(seat);
  frame.addEventListener("load", () => {
    if (mounts.get(seat) !== frame) return;
    bench.mount(seat, frame.contentWindow);
    refreshSoon();
  }, { once: true });
  if (prior) prior.replaceWith(frame);
  else frames.append(frame);
  mounts.set(seat, frame);
}
function initializeSeat(seat) {
  const profile = getProfile(seat);
  preferences.set(seat, {
    program: programList(seat)[0].key,
    filter: "all",
    page: 0,
    receipt: null,
    sample: null,
    replay: null,
    sheet: new CueSheet(seat),
    cue: { action: "section", value: "coast", message: "" },
    trail: { first: 0, last: null },
    comparison: { filter: "all", first: null, second: null, show: "all" },
    archive: { mode: "all", first: null, second: null },
    library: { name: "", selected: null, libraryNotice: "", isRemoving: null }
  });
  const control = button(profile.title, () => {
    active = seat;
    refresh();
  }, { id: "select-" + seat });
  navigation.set(seat, control);
  seatNav.append(control);
  mountFrame(seat);
}
function initializeView([id, title]) {
  const control = button(title, () => {
    view = id;
    refresh();
  }, { id: "view-" + id });
  tabs.set(id, control);
  workNav.append(control);
}
function selectNavigation() {
  for (const [seat, node] of navigation) {
    const selected = active === seat;
    node.setAttribute("aria-pressed", String(selected));
    mounts.get(seat).hidden = !selected;
    const slot = bench.registry.read(seat);
    node.title = slot ? phaseLabels[slot.phase] : "正在开席";
  }
  for (const [id, tab] of tabs) {
    tab.setAttribute("aria-pressed", String(id === view));
  }
}
function actionsFor(seat) {
  return {
    toggle() {
      bench.toggle(seat);
      refresh();
    },
    release() {
      bench.release(seat);
      refresh();
    },
    renew() {
      bench.release(seat);
      const pref = preferences.get(seat);
      pref.page = 0;
      pref.receipt = null;
      mountFrame(seat);
      refresh();
    }
  };
}
function updateWork(state, pref) {
  if (view === "rehearsal") {
    work.replaceChildren(
      rehearsalPane(state, pref, bench, refresh), walkPane(state, bench, refresh),
      replayPane(state, pref, bench, refresh)
    );
  } else if (view === "cues") {
    work.replaceChildren(
      cuePane(state, pref.sheet, pref.cue, bench, refresh),
      libraryPane(library, pref.sheet, pref.library, refresh)
    );
  } else if (view === "trail") {
    work.replaceChildren(trailPane(state, pref.trail, bench, refresh));
  } else if (view === "compare") {
    work.replaceChildren(comparisonPane(state, pref.comparison, refresh));
  } else if (view === "receipts") {
    work.replaceChildren(receiptPane(state, pref, refresh));
  } else {
    work.replaceChildren(
      capturePane(state, bench, pref, refresh),
      shelfPane(state, pref, bench, refresh),
      referencePane(state),
      archivePane(state, pref.archive, refresh)
    );
  }
}
function refresh() {
  selectNavigation();
  const pref = preferences.get(active);
  const state = bench.snapshot(active, pref.filter);
  document.body.dataset.activeSeat = active;
  document.body.dataset.phase = state.slot?.phase ?? "opening";
  commands.replaceChildren(seatControls(state, actionsFor(active)));
  preview.replaceChildren(previewPane(state));
  const notice = state.notice?.text || bench.shelf.notice;
  message.textContent = notice || (storage ? "" : "本次样张仅在当前页面保存。");
  message.hidden = !message.textContent;
  updateWork(state, pref);
}
window.addEventListener("message", event => {
  bench.receive(event);
  refreshSoon();
});
for (const seat of seats()) initializeSeat(seat);
for (const tab of views) initializeView(tab);
setInterval(() => {
  if (!bench.runner.active.size) return;
  bench.runner.expire();
  refreshSoon();
}, 500);
refresh();
