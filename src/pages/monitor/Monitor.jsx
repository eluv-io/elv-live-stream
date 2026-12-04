import {useEffect, useState} from "react";
import {observer} from "mobx-react-lite";
import {ActionIcon, Box, Button, Checkbox, Flex, Group, Loader, Menu, Text, Title} from "@mantine/core";
import {useClipboard, useDebouncedValue} from "@mantine/hooks";
import Actions from "@/components/table/actions/Actions.jsx";
import TagFilterRow from "@/components/table/tag-filter-row/TagFilterRow.jsx";
import BatchActions from "@/components/table/batch-actions/BatchActions.jsx";
import StatusSummaryBar from "@/components/table/status-summary-bar/StatusSummaryBar.jsx";
import useStreamBatchActions from "@/pages/streams/useStreamBatchActions.jsx";
import {CountByTile, MatchesTiles, STATUS_TILES} from "@/stores/lib/streamStatusTiles.ts";
import {useWindowVirtualizer} from "@tanstack/react-virtual";

import {streamModalStore, rootStore, streamStatusStore, streamDetailStore, streamListStore} from "@/stores/index.ts";
import {StreamIsActive} from "@/utils/stream/stream.ts";
import {SortTable} from "@/utils/helpers.ts";
import VideoContainer from "@/components/video-container/VideoContainer.jsx";
import PageContainer from "@/components/page-container/PageContainer.jsx";
import {ExternalLinkIcon, TrashIcon} from "@/assets/icons/index.js";
import StatusIndicator from "@/components/status-indicator/StatusIndicator.jsx";
import {
  IconCircleX,
  IconCopy,
  IconDeviceAnalytics,
  IconDotsVertical,
  IconListCheck,
  IconPlayerPlay,
  IconPlayerStop
} from "@tabler/icons-react";
import {STATUS_MAP} from "@/utils/constants.ts";
import {notifications} from "@mantine/notifications";
import {useNavigate} from "react-router-dom";
import {TsPackagingOnly} from "@/utils/stream/streamActions.jsx";
import styles from "./Monitor.module.css";

const COLS = 4;

const OverflowMenu = observer(({stream}) => {
  const [opened, setOpened] = useState(false);
  const clipboard = useClipboard({timeout: 400});
  const navigate = useNavigate();

  const data = {
    objectId: stream.objectId,
    name: stream.title
  };

  const iconProps = {
    width: 18,
    height: 18
  };

  const tsPackagingOnly = TsPackagingOnly(stream);

  const OPTIONS = [
    {
      id: "embed-link",
      label: "Copy Embed URL",
      Icon: <IconCopy {...iconProps} />,
      hide: !stream.embedUrl,
      onClick: async() => {
        const url = await streamDetailStore.EmbedUrl({objectId: stream.objectId});
        clipboard.copy(url);
        notifications.show({title: "Copied embed url", message: ""});
      }
    },
    {id: "divider-1", divider: true, hide: !stream.embedUrl},
    {
      id: "view-stream",
      label: "View Stream",
      title: tsPackagingOnly ? "Preview unavailable for Transport Stream-only packaging" : undefined,
      Icon: <IconDeviceAnalytics {...iconProps} />,
      hide: !stream.status || ![STATUS_MAP.STARTING, STATUS_MAP.RUNNING, STATUS_MAP.STALLED].includes(stream.status),
      disabled: tsPackagingOnly,
      onClick: () => navigate(`/streams/${stream.objectId}/preview`)
    },
    {
      id: "check-stream",
      label: "Check Stream",
      Icon: <IconListCheck {...iconProps} />,
      hide: ![STATUS_MAP.UNINITIALIZED, STATUS_MAP.INACTIVE].includes(stream.status),
      onClick: () => streamModalStore.SetModal({
        data,
        slug: stream.slug,
        op: "CHECK",
        notifications
      })
    },
    {
      id: "stop-stream",
      label: "Stop Stream",
      Icon: <IconPlayerStop {...iconProps} />,
      hide: !stream.status || ![STATUS_MAP.STARTING, STATUS_MAP.RUNNING, STATUS_MAP.STALLED].includes(stream.status),
      onClick: () => streamModalStore.SetModal({
        data,
        slug: stream.slug,
        op: "STOP",
        notifications
      })
    },
    {
      id: "fabric-browser-stream",
      label: "Open in Fabric Browser",
      Icon: <ExternalLinkIcon {...iconProps} />,
      onClick: () => rootStore.client.SendMessage({
        options: {
          operation: "OpenLink",
          libraryId: stream.libraryId,
          objectId: stream.objectId
        },
        noResponse: true
      })
    },
    {
      id: "deactivate-stream",
      label: "Deactivate Stream",
      Icon: <IconCircleX {...iconProps} />,
      hide: !stream.status || stream.status !== STATUS_MAP.STOPPED,
      onClick: () => streamModalStore.SetModal({
        data,
        slug: stream.slug,
        op: "DEACTIVATE",
        notifications
      })
    },
    {
      id: "delete-stream",
      label: "Delete Stream",
      Icon: <TrashIcon {...iconProps} />,
      disabled: StreamIsActive(stream.status),
      onClick: () => streamModalStore.SetModal({
        data,
        slug: stream.slug,
        op: "DELETE",
        notifications
      })
    },
  ];

  return (
    <Menu ml="auto" position="bottom-end" opened={opened} onChange={setOpened}>
      <Menu.Target>
        <ActionIcon variant="white" color="elv-gray.9" size="xs">
          <IconDotsVertical height={"100%"} />
        </ActionIcon>
      </Menu.Target>
      <Menu.Dropdown>
        {
          OPTIONS
            .filter(item => !item.hide)
            .map(item => (
            item.divider ?
              <Menu.Divider key={item.id} /> :
              <Menu.Item
                key={item.id}
                leftSection={item.Icon}
                color="var(--mantine-color-elv-gray-9)"
                onClick={() => { setOpened(false); item.onClick(); }}
                disabled={item.disabled}
                title={item.title}
              >
                { item.label }
              </Menu.Item>
          ))
        }
      </Menu.Dropdown>
    </Menu>
  );
});

const GridItem = observer(({stream, index, selected, onSelectedChange}) => {
  const record = streamStatusStore.streams?.[stream.slug] ?? stream;
  const tsPackagingOnly = TsPackagingOnly(record);

  return (
    <Flex direction="column" w="100%" style={{minWidth: 0}}>
      <Box pos="relative" className={styles.thumbnail}>
        <VideoContainer
          index={index}
          slug={record.slug}
          showPreview={streamStatusStore.showMonitorPreviews && !tsPackagingOnly}
          playable={record.status === "running" && !tsPackagingOnly}
          capLevelToPlayerSize
        />
        <Checkbox
          className={styles.thumbnailCheckbox}
          classNames={{input: styles.thumbnailCheckboxInput}}
          radius={2}
          data-checked={selected || undefined}
          checked={selected}
          onChange={event => onSelectedChange(event.currentTarget.checked)}
          aria-label={`Select ${record.title || record.objectId}`}
        />
      </Box>
      <Flex flex={1} p="0.5rem 0 0.5rem" w="100%">
        <Flex direction="column" w="100%" gap={0}>
          <Group mb={5} gap={10} w="100%" maw="100%" wrap="nowrap">
            {
              record.status && [STATUS_MAP.INACTIVE, STATUS_MAP.STOPPED].includes(record.status) &&
              <Button
                classNames={{root: styles.buttonInput, section: styles.buttonSection}}
                size="xs"
                mih="15px"
                h={25}
                leftSection={<IconPlayerPlay height={12} width={12} />}
                onClick={() => {
                  streamModalStore.SetModal({
                    data: {
                      objectId: record.objectId,
                      name: record.title
                    },
                    op: "START",
                    slug: record.slug,
                    notifications
                  });
                }}
              >
                <Group gap={5}>
                  <Text fz={12} fw={600} truncate>
                    Start Stream
                  </Text>
                </Group>
              </Button>
            }
            <Title order={3} lineClamp={1} c="elv-gray.9" lh={1}>
              { record.title }
            </Title>
            <OverflowMenu stream={record} />
          </Group>
          <Text c="elv-gray.6" fz={12} fw={500} mb={5} truncate="end" lh={1}>
            { record.objectId || "" }
          </Text>
          <Flex align="flex-end" justify="space-between">
            {
              record.status &&
              <StatusIndicator
                status={record.status}
                errors={record.errors}
                quality={record.quality}
                size="sm"
              />
            }
          </Flex>
        </Flex>
      </Flex>
    </Flex>
  );
});

const Monitor = observer(() => {
  const [filter, setFilter] = useState("");
  const [tagFilter, setTagFilter] = useState([]);
  const [statusFilter, setStatusFilter] = useState([]);
  const [selectedRecords, setSelectedRecords] = useState([]);
  const [debouncedFilter] = useDebouncedValue(filter, 200);

  useEffect(() => {
    // Monitor needs every stream, not just the streams page's date-filtered set.
    if(!streamListStore.streamsLoaded || streamListStore.streamsScope !== "all") {
      streamListStore.LoadStreamList({scoped: false});
    }
  }, []);

  const textFilter = debouncedFilter.toLowerCase();
  const streamsBeforeStatusFilter = !streamStatusStore.streams ? undefined :
    Object.values(streamStatusStore.streams)
      .filter(record => {
        const matchesText = !textFilter ||
          record.title?.toLowerCase().includes(textFilter) ||
          record.objectId?.toLowerCase().includes(textFilter);
        const matchesTags = tagFilter.length === 0 ||
          tagFilter.some(tag => streamListStore.StreamMatchesTag(record, tag));
        return matchesText && matchesTags;
      })
      .sort(SortTable({sortStatus: {columnAccessor: "title", direction: "asc"}}));
  const streams = streamsBeforeStatusFilter?.filter(record => MatchesTiles(record, statusFilter));

  const rows = [];
  for(let i = 0; i < (streams?.length ?? 0); i += COLS) {
    rows.push(streams.slice(i, i + COLS));
  }

  const {actions: batchActions, modals: batchModals} = useStreamBatchActions({selectedRecords, setSelectedRecords});
  const allSelected = !!streams?.length && streams.every(r => selectedRecords.some(s => s.slug === r.slug));
  const IsSelected = record => selectedRecords.some(r => r.slug === record.slug);
  const SetSelected = (record, selected) => setSelectedRecords(current =>
    selected ? [...current, record] : current.filter(r => r.slug !== record.slug)
  );

  const SetStatusFilter = keys => {
    setStatusFilter(keys);
    setSelectedRecords(current => current.filter(r => MatchesTiles(streamStatusStore.streams[r.slug] ?? r, keys)));
  };

  const rowVirtualizer = useWindowVirtualizer({
    count: rows.length,
    estimateSize: () => 375,
    overscan: 2
  });

  return (
    <PageContainer
      title="Monitor"
    >
      <Actions
        mb={16}
        actions={[{
          label: streamStatusStore.showMonitorPreviews ? "Hide Previews" : "Show Previews",
          id: "toggle-previews",
          variant: "outline",
          onClick: () => streamStatusStore.ToggleMonitorPreviews()
        }]}
        searchValue={filter}
        onSearchChange={event => setFilter(event.target.value)}
        tagOptions={streamListStore.allTags}
        tagFilter={tagFilter}
        onTagFilterChange={setTagFilter}
      />
      <StatusSummaryBar
        tiles={STATUS_TILES}
        counts={CountByTile(streamsBeforeStatusFilter ?? [])}
        selected={statusFilter}
        onChange={SetStatusFilter}
        loading={streamListStore.statusTilesLoading}
      />
      <TagFilterRow
        tags={streamListStore.allTags}
        selectedTags={tagFilter}
        onTagToggle={(tag) => {
          setTagFilter(current =>
            current.includes(tag) ? current.filter(t => t !== tag) : [...current, tag]
          );
          setSelectedRecords([]);
        }}
        onClearAll={() => setTagFilter([])}
      />
      <BatchActions
        selectedRecords={selectedRecords}
        allSelected={allSelected}
        selectAllDisabled={!streams}
        SelectAll={() => setSelectedRecords(allSelected ? [] : streams)}
        actions={batchActions}
        summary={streams ? `Showing ${streams.length.toLocaleString()} of ${Object.keys(streamStatusStore.streams).length.toLocaleString()} streams` : null}
      />
      {
        !streams ?
          <Box maw={200}>
            <Loader />
          </Box> :
          streams.length === 0 ? (debouncedFilter ? "No Matching Streams" : "No Streams Found") :
            <div style={{ height: rowVirtualizer.getTotalSize(), position: "relative" }}>
              {rowVirtualizer.getVirtualItems().map((virtualRow, rowPos) => {
                const rowStreams = rows[virtualRow.index];
                return (
                  <div
                    key={virtualRow.key}
                    data-index={virtualRow.index}
                    ref={rowVirtualizer.measureElement}
                    style={{
                      position: "absolute",
                      top: 0,
                      left: 0,
                      width: "100%",
                      transform: `translateY(${virtualRow.start}px)`,
                      display: "grid",
                      gridTemplateColumns: `repeat(${COLS}, minmax(0, 1fr))`,
                      gap: "var(--mantine-spacing-lg)",
                      paddingBottom: "var(--mantine-spacing-lg)",
                    }}
                  >
                    {rowStreams.map((stream, colIndex) => (
                      <GridItem
                        key={stream.slug}
                        stream={stream}
                        index={rowPos * COLS + colIndex}
                        selected={IsSelected(stream)}
                        onSelectedChange={selected => SetSelected(stream, selected)}
                      />
                    ))}
                  </div>
                );
              })}
            </div>
      }
      {batchModals}
    </PageContainer>
  );
});

export default Monitor;
