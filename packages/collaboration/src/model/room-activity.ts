/** Plain room activity consumed after a host has decoded its transport format. */
export interface RoomActivityReply {
  authorId: string;
  authorName: string;
  timestamp: number;
}

export interface RoomActivityComment {
  authorId: string;
  authorName: string;
  authorColor: string;
  timestamp: number;
  replies: readonly RoomActivityReply[];
}

export interface RoomActivityChange {
  timestamp: number;
}

export interface RoomActivityChat {
  authorId: string;
  authorName: string;
  authorColor: string;
  ts: number;
}

/** Count each authored comment, reply, and chat message for the contribution chart. */
export function contributionCounts(
  comments: readonly RoomActivityComment[],
  chat: readonly RoomActivityChat[],
): Map<string, { name: string; color: string; count: number }> {
  const out = new Map<string, { name: string; color: string; count: number }>();
  const bump = (id: string, name: string, color: string) => {
    const prev = out.get(id);
    if (prev) prev.count += 1;
    else out.set(id, { name, color, count: 1 });
  };
  for (const c of comments) {
    bump(c.authorId, c.authorName, c.authorColor);
    for (const r of c.replies) bump(r.authorId, r.authorName, "#64748b");
  }
  for (const m of chat) bump(m.authorId, m.authorName, m.authorColor);
  return out;
}

/** Local-hour buckets for comment, reply, change, and chat activity. */
export function hourlyActivity(
  comments: readonly RoomActivityComment[],
  changes: readonly RoomActivityChange[],
  chat: readonly RoomActivityChat[],
): number[] {
  const buckets = new Array<number>(24).fill(0);
  const add = (ts: number) => {
    if (!Number.isFinite(ts) || ts <= 0) return;
    const h = new Date(ts).getHours();
    if (h >= 0 && h < 24) buckets[h] += 1;
  };
  for (const c of comments) {
    add(c.timestamp);
    for (const r of c.replies) add(r.timestamp);
  }
  for (const ch of changes) add(ch.timestamp);
  for (const m of chat) add(m.ts);
  return buckets;
}
