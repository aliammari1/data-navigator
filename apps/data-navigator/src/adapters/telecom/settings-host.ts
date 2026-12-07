import {
  telecomDatasetHost,
  telecomLegacySnapshotHost,
  telecomSettingsHost,
} from "@dn/telecom/domain/host-ports";
import {
  getAnalyticsSnapshotRemote,
  listAnalyticsSnapshotsRemote,
  saveAnalyticsSnapshotRemote,
} from "@/adapters/settings/analytics-snapshot-client";
import { getAppSettingRemote, putAppSettingRemote } from "@/adapters/settings/settings-client";
import { appDb } from "@/adapters/storage/app-db";
import { useDataStore } from "@/core/stores/data-store";

telecomSettingsHost.bind({
  getAppSetting: (namespace, key) => getAppSettingRemote(namespace, key),
  putAppSetting: (namespace, key, value) => putAppSettingRemote(namespace, key, value),
  saveSnapshot: (input) => saveAnalyticsSnapshotRemote(input),
  listSnapshots: (...args) => listAnalyticsSnapshotsRemote(...args),
  getSnapshot: (id) => getAnalyticsSnapshotRemote(id),
});

telecomDatasetHost.bind({
  getDatasetTableName: (datasetId) => {
    const dataset = useDataStore.getState().getDatasetById(datasetId);
    return dataset?.viewName || dataset?.tableName;
  },
});

telecomLegacySnapshotHost.bind({
  readAll: () => appDb.analyticsSnapshots.toArray(),
  clear: () => appDb.analyticsSnapshots.clear(),
});
