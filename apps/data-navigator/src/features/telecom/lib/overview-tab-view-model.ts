import type { DashboardCardItem } from "@/features/telecom/components/draggable-auto-grid";

export const OVERVIEW_CARD_ORDER_KEY = "telecom-overview-card-order-v1";

export function sortCardsBySavedOrder(
  cards: DashboardCardItem[],
  savedOrder: string[],
): DashboardCardItem[] {
  const byId = new Map(cards.map((card) => [card.id, card]));
  const ordered = savedOrder.map((id) => byId.get(id)).filter(Boolean) as DashboardCardItem[];
  const missing = cards.filter((card) => !savedOrder.includes(card.id));
  return [...ordered, ...missing];
}

export function readOverviewCardOrder(): string[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const saved = localStorage.getItem(OVERVIEW_CARD_ORDER_KEY);
    return saved ? (JSON.parse(saved) as string[]) : [];
  } catch {
    return [];
  }
}

export function saveOverviewCardOrder(order: string[]) {
  try {
    localStorage.setItem(OVERVIEW_CARD_ORDER_KEY, JSON.stringify(order));
  } catch {}
}
