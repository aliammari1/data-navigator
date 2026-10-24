export const COLLAB_OPEN_LAN_EVENT = "dn:collab-open-lan";

export function openCollabLanPanel() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(COLLAB_OPEN_LAN_EVENT));
}
