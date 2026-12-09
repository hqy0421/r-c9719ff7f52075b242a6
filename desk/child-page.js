import { actionNames, actionInfo } from "../contract/catalog.js";
import { getProfile, isSeat, permits } from "../contract/profiles.js";
import { ChildPort } from "../connection/child.js";
import { button, chooser, element, menuActions, phaseLabels, statusLabel, wrap } from "./elements.js";

function childPage(seat) {
  const profile = getProfile(seat);
  const root = document.querySelector("main");
  const phaseNode = element("span", "pill");
  const controls = element("div", "child-controls");
  const history = element("output", "receipt-line");
  const prefix = element("strong", "", profile.title + " · 子页发件口");
  const lastText = element("span", "caption");
  root.append(
    wrap("header", "seat-title", prefix, phaseNode),
    controls,
    wrap("div", "child-status", lastText, history)
  );
  let action = "section";
  let value = actionInfo(action).values[0];
  const port = new ChildPort(seat, location.origin, window.parent, refreshState);
  const send = button("发送", () => port.submit(action, value), {
    primary: true, id: "send"
  });
  const repeat = button("重送上次", () => {
    const last = port.snapshot().last;
    if (last) port.repeat(last.id);
  }, { id: "repeat" });
  function buildSelectors() {
    const actionOptions = actionNames().map(name => ({
      title: actionInfo(name).title + (permits(seat, name) ? "" : "（范围核对）"),
      value: name
    }));
    const actionPicker = chooser("动作", actionOptions, action, selected => {
      action = selected;
      value = actionInfo(action).values[0];
      buildSelectors();
    });
    const valuePicker = chooser("取值", menuActions(action, actionInfo(action).values), value, selected => {
      value = selected;
    });
    controls.replaceChildren(actionPicker, valuePicker, wrap("div", "commands", send, repeat));
  }
  function refreshState(state) {
    phaseNode.textContent = phaseLabels[state.phase];
    phaseNode.className = "pill " + (state.phase === "ready" ? "good" : "neutral");
    send.disabled = !state.instance || state.phase === "closed";
    repeat.disabled = !state.last || state.phase === "closed";
    lastText.textContent = state.last ? "最近发件 " + state.last.id : "尚无发件";
    const receipt = state.receipts[0];
    history.textContent = receipt
      ? "交付 " + receipt.id + " · " + statusLabel(receipt.status) + " · 修订 " + receipt.revision
      : "等待回执";
    root.dataset.phase = state.phase;
    root.dataset.instance = String(state.instance);
  }
  buildSelectors();
  refreshState(port.snapshot());
  window.addEventListener("message", event => port.receive(event));
}
const seat = new URL(location.href).searchParams.get("seat");
if (isSeat(seat) && window.parent !== window) {
  childPage(seat);
} else {
  document.querySelector("main").textContent = "请从契约台打开子页发件口。";
}
