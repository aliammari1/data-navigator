import { captureTelecomExport } from "@dn/telecom/domain/editable-export";
import { telecomExportHost } from "@dn/telecom/domain/host-ports";
import { getExportBranding } from "@/core/branding/export-branding";
import { renderMoudirExport } from "./moudir-export";

telecomExportHost.bind({
  getExportBranding: () => getExportBranding(),
  captureTelecomExport: (options) =>
    captureTelecomExport(options as Parameters<typeof captureTelecomExport>[0]),
  renderMoudirExport: (snapshot) =>
    renderMoudirExport(snapshot as Parameters<typeof renderMoudirExport>[0]),
});
