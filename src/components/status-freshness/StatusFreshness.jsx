import {observer} from "mobx-react-lite";
import {ActionIcon, Group, Text, Tooltip} from "@mantine/core";
import {IconAlertTriangle, IconRefresh} from "@tabler/icons-react";
import {streamStatusStore} from "@/stores/index.ts";
import {FormatStatusAge} from "@/components/status-freshness/statusFreshness.js";

// The icon refreshes status only; page Refresh actions reload everything.
const StatusFreshness = observer(({mb}) => {
  const {lastStatusRefreshAt, statusAgeMs, isStatusStale, offline, loadingStatus} = streamStatusStore;

  const updatedAt = lastStatusRefreshAt === null ? null :
    new Date(lastStatusRefreshAt).toLocaleTimeString([], {hour: "numeric", minute: "2-digit", second: "2-digit"});
  // Age only when stale - otherwise it's always under a minute.
  const age = isStatusStale ? ` (${FormatStatusAge(statusAgeMs)})` : "";

  let label;
  if(offline) {
    label = updatedAt ? `Offline - status last updated ${updatedAt}${age}` : "Offline - status not updating";
  } else if(updatedAt === null) {
    label = isStatusStale ? "Status not loaded" : "Loading status...";
  } else {
    label = `Status updated ${updatedAt}${age}`;
  }

  const color = isStatusStale ? "orange.7" : "elv-gray.6";

  return (
    <Group gap={4} justify="flex-end" wrap="nowrap" mb={mb} data-testid="status-freshness">
      {isStatusStale && <IconAlertTriangle size={14} color={"var(--mantine-color-orange-7)"} />}
      <Text fz="xs" c={color} fw={isStatusStale ? 600 : 400}>{label}</Text>
      <Tooltip label="Refresh status">
        <ActionIcon
          variant="subtle"
          color="elv-gray.6"
          size="sm"
          loading={loadingStatus}
          aria-label="Refresh status"
          onClick={() => streamStatusStore.RefreshStatus()}
        >
          <IconRefresh size={14} />
        </ActionIcon>
      </Tooltip>
    </Group>
  );
});

export default StatusFreshness;
