import { getDesktopCanvas } from "@dn/desktop";
import { useViewportReflow as usePackageViewportReflow } from "@dn/desktop/viewport-reflow";
import { useDesktopStore } from "@/core/stores/desktop-store";

const reflowWindows: Parameters<typeof usePackageViewportReflow>[0] = () => {
  useDesktopStore.getState().reflowWindows(getDesktopCanvas());
};

export function useViewportReflow(): void {
  usePackageViewportReflow(reflowWindows);
}
