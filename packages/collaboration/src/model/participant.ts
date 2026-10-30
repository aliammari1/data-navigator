export type ParticipantRole = "host" | "editor" | "commenter" | "viewer";

export type PresenceState = "active" | "idle" | "offline";

export interface ParticipantCursor {
  x: number;
  y: number;
  page?: string;
}

export interface Participant {
  id: string;
  name: string;
  avatarUrl?: string;
  color: string;
  role: ParticipantRole;
  presence: PresenceState;
  lastSeen: number;
  cursor?: ParticipantCursor;
}
