import { telecomDateReportHost } from "@dn/telecom/domain/host-ports";
import { localFileExists, readLocalFile } from "@/adapters/electron/electron-fs";
import { useDataStore } from "@/core/stores/data-store";
import { useDesktopStore } from "@/core/stores/desktop-store";
import { useFoldersStore } from "@/core/stores/folders-store";

telecomDateReportHost.bind({
  localFileExists,
  readLocalFile,
  listDesktopFiles: () => useDesktopStore.getState().desktopFiles,
  listDatasets: () => useDataStore.getState().datasets,
  listCatalogExports: () => useFoldersStore.getState().catalogExports,
});
