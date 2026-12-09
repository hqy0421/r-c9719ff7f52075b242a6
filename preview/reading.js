import { cardInfo, sectionInfo, valueLabel } from "../contract/catalog.js";

export function readingPlan(surface) {
  if (!surface) return null;
  const section = sectionInfo(surface.section);
  const currentIndex = section.cards.indexOf(surface.focus);
  return {
    zone: section.title,
    entries: section.cards.map((id, index) => ({
      id,
      index,
      ...cardInfo(id),
      current: index === currentIndex,
      visitedBefore: index < currentIndex
    })),
    panel: valueLabel(surface.panel),
    caption: valueLabel(surface.caption),
    previous: section.cards[currentIndex - 1] ?? null,
    upcoming: section.cards[currentIndex + 1] ?? null
  };
}
export function nextReadingAction(surface) {
  const plan = readingPlan(surface);
  if (!plan || !plan.upcoming) return null;
  const card = cardInfo(plan.upcoming);
  return { action: "focus", value: plan.upcoming, title: card.title };
}
export function readingRecords(plan) {
  return plan.entries.map(item => ({
    ...item,
    position: item.current ? "当前" : item.visitedBefore ? "在前" : "待讲"
  }));
}
