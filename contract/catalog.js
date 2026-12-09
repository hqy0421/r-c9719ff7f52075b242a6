const sections = {
  coast: {
    title: "海岸",
    subtitle: "潮间带的材料与记号",
    cards: ["shell", "tide", "stone"],
    accent: "lagoon"
  },
  ridge: {
    title: "山脊",
    subtitle: "高处的风与岩层",
    cards: ["stone", "fern", "wind"],
    accent: "moss"
  },
  field: {
    title: "平原",
    subtitle: "田野观测与手记",
    cards: ["fern", "reed", "clay"],
    accent: "ochre"
  }
};
const cards = {
  shell: ["贝壳切片", "海水留下层层纹理。", "标本"],
  tide: ["潮汐刻度", "刻线记录同一海湾的水面变化。", "观测"],
  stone: ["岩层拓片", "同一岩样在海岸和山脊有不同的解读。", "标本"],
  fern: ["蕨叶印记", "叶脉图可与平原记录对读。", "手记"],
  wind: ["风向笔记", "山脊测站按方位整理观测。", "观测"],
  reed: ["芦苇编片", "交织次序保留了采集地的手工记忆。", "标本"],
  clay: ["土样色卡", "细粒土样按自然色阶排放。", "手记"]
};
const operations = {
  section: {
    title: "切换展区",
    field: "section",
    values: Object.keys(sections),
    group: "route"
  },
  focus: {
    title: "点选展签",
    field: "focus",
    values: Object.keys(cards),
    group: "route"
  },
  caption: {
    title: "调整解说",
    field: "caption",
    values: ["brief", "detail", "hidden"],
    group: "reading"
  },
  density: {
    title: "展签间距",
    field: "density",
    values: ["roomy", "close"],
    group: "layout"
  },
  panel: {
    title: "开合讲解板",
    field: "panel",
    values: ["open", "folded"],
    group: "reading"
  },
  lighting: {
    title: "展台光色",
    field: "lighting",
    values: ["paper", "amber", "slate"],
    group: "layout"
  }
};
const labels = {
  brief: "摘要",
  detail: "全文",
  hidden: "收起解说",
  roomy: "舒展",
  close: "紧凑",
  open: "展开",
  folded: "折叠",
  paper: "纸白",
  amber: "琥珀",
  slate: "岩灰"
};
export function sectionNames() {
  return Object.keys(sections);
}
export function sectionInfo(name) {
  if (!Object.hasOwn(sections, name)) return null;
  const section = sections[name];
  return { ...section, cards: [...section.cards] };
}
export function cardInfo(name) {
  if (!Object.hasOwn(cards, name)) return null;
  const [title, body, category] = cards[name];
  return { title, body, category };
}
export function actionNames() {
  return Object.keys(operations);
}
export function actionInfo(name) {
  if (!Object.hasOwn(operations, name)) return null;
  const op = operations[name];
  return { ...op, values: [...op.values] };
}
export function allowedValue(action, value) {
  return typeof value === "string" &&
    Object.hasOwn(operations, action) &&
    operations[action].values.includes(value);
}
export function valueLabel(value) {
  if (Object.hasOwn(labels, value)) return labels[value];
  if (Object.hasOwn(cards, value)) return cards[value][0];
  if (Object.hasOwn(sections, value)) return sections[value].title;
  return String(value);
}
