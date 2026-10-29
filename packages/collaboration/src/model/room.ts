export type RoomStatus = "active" | "locked" | "archived";

export interface RoomMetadata {
  id: string;
  name: string;
  workspaceId: string;
  status: RoomStatus;
  createdAt: number;
  updatedAt: number;
  tags?: string[];
}
