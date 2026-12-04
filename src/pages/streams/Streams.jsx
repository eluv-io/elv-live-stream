import {useEffect} from "react";
import {observer} from "mobx-react-lite";
import {useNavigate} from "react-router-dom";
import {useDisclosure} from "@mantine/hooks";
import {ActionIcon, Button, Divider, Group, Popover, Select, Text, Tooltip} from "@mantine/core";
import {DatePicker} from "@mantine/dates";
import DuplicateStreamModal from "@/pages/streams/modals/DuplicateStreamModal.jsx";
import EditTagsModal from "@/pages/streams/modals/EditTagsModal.jsx";
import {settingsStore, streamModalStore, streamStatusStore, streamGroupStore, streamListStore} from "@/stores/index.ts";
import {DATE_RANGE_PRESET_OPTIONS, FormatDateFilter, FormatDateRangeLabel, ShiftDateRangePreset, SortStreams} from "@/utils/helpers.ts";
import {useDebouncedCallback} from "@mantine/hooks";
import PageContainer from "@/components/page-container/PageContainer.jsx";
import StreamsTable from "@/pages/streams/table/StreamsTable.jsx";
import Actions from "@/components/table/actions/Actions.jsx";
import TagFilterRow from "@/components/table/tag-filter-row/TagFilterRow.jsx";
import BatchActions from "@/components/table/batch-actions/BatchActions.jsx";
import StatusSummaryBar from "@/components/table/status-summary-bar/StatusSummaryBar.jsx";
import {STATUS_TILES} from "@/stores/lib/streamStatusTiles.ts";
import {notifications} from "@mantine/notifications";
import {IconArrowsMaximize, IconArrowsMinimize, IconChevronLeft, IconChevronRight, IconCopy, IconLabel, IconPlayerPlay, IconPlayerStop, IconRefresh, IconTrash} from "@tabler/icons-react";
import {CalendarMonthIcon, EndIcon} from "@/assets/icons/index.js";
import styles from "./Streams.module.css";

const EndRecordingIcon = (props) => <EndIcon width={16} height={16} {...props} />;

const Streams = observer(() => {
  const [showDuplicateModal, {open: openDuplicate, close: closeDuplicate}] = useDisclosure(false);
  const [showEditTagsModal, {open: openEditTags, close: closeEditTags}] = useDisclosure(false);
  const [showDatePicker, {toggle: toggleDatePicker, close: closeDatePicker}] = useDisclosure(false);
  const navigate = useNavigate();

  // Date filter lives in the store (session-persisted) so it survives navigating
  // to a stream detail page and back.
  const {datePreset, referenceDate, selectedRecords, sortStatus} = streamListStore;
  const setSelectedRecords = streamListStore.SetSelectedRecords;

  const ToggleGroup = (titleId) => streamGroupStore.ToggleExpandedGroup(titleId);

  const ViewGroupSummary = (group) => navigate(`/streams/groups/${group.titleId}`);

  // A new date query reloads the list; collapse every group so the fresh set starts collapsed.
  const SelectDatePreset = (preset) => {
    streamListStore.SetDateFilter({preset});
    streamGroupStore.CollapseAllGroups();
    DebouncedRefresh();
  };

  const SelectToday = () => {
    streamListStore.SetDateFilter({preset: "day", referenceDate: new Date()});
    streamGroupStore.CollapseAllGroups();
    DebouncedRefresh();
  };

  const SelectDate = (value) => {
    if(!value) { return; }

    const [year, month, day] = value.split("-").map(Number);
    streamListStore.SetDateFilter({preset: "day", referenceDate: new Date(year, month - 1, day)});
    streamGroupStore.CollapseAllGroups();
    DebouncedRefresh();
    closeDatePicker();
  };

  const ShiftDate = (direction) => {
    streamListStore.SetDateFilter({
      preset: datePreset,
      referenceDate: ShiftDateRangePreset(datePreset, referenceDate, direction)
    });
    streamGroupStore.CollapseAllGroups();
    DebouncedRefresh();
  };

  // Date scoping is only enforceable through the tenant content-group query - the
  // legacy site-object stream list can't filter by date, so hide the controls there.
  const showDateControls = settingsStore.useDateFilter && settingsStore.useContentGroup;

  useEffect(() => {
    // A restored declared-tag selection needs the declared list before it can scope the query
    if(!settingsStore.loadedDeclaredTags) {
      const before = DeclaredTagQueryKey();
      Promise.resolve(settingsStore.LoadDeclaredTags()).then(() => {
        if(settingsStore.useContentGroup && before !== DeclaredTagQueryKey()) {
          streamListStore.LoadStreamList({reload: true});
        }
      });
    }

    // Reload if nothing is loaded, or if what's loaded is another page's set (all / mapped) -
    // the streams page needs its date-filtered view.
    if(!streamListStore.streamsLoaded || streamListStore.streamsScope !== "dated") {
      streamListStore.LoadStreamList();
    }
  }, []);

  const DebouncedRefresh = useDebouncedCallback(async() => {
    await streamListStore.LoadStreamList({reload: true});
  }, 500);

  // Search is client-side, but an active search needs the full set without paging, so a change reloads (debounced).
  const DebouncedSearchReload = useDebouncedCallback(async() => {
    await streamListStore.LoadStreamList({reload: true});
  }, 400);

  // Selected tags are tenant-query terms, so changing them re-runs it.
  const DeclaredTagQueryKey = () => streamListStore.tenantTagTerms.join("|");

  const SetTagFilter = (tags) => {
    const before = DeclaredTagQueryKey();
    streamListStore.SetTableTagFilter(tags);
    if(settingsStore.useContentGroup && before !== DeclaredTagQueryKey()) {
      streamGroupStore.CollapseAllGroups();
      streamListStore.MarkStreamsLoading();
      DebouncedSearchReload();
    }
  };

  const OnSearchChange = (event) => {
    streamListStore.SetTableFilter(event.target.value);
    if(settingsStore.useContentGroup) {
      streamGroupStore.CollapseAllGroups();
      streamListStore.MarkStreamsLoading();
      DebouncedSearchReload();
    }
  };

  const records = streamListStore.filteredStreams.slice().sort(SortStreams({sortStatus}));
  const allSelected = records.length > 0 && records.every(r => selectedRecords.some(s => s.slug === r.slug));

  // Stable position (objectId -> index) over the full, unfiltered sorted list, so a
  // group row stays put when a tag/text filter hides some of its members.
  const streamOrder = new Map(
    Object.values(streamStatusStore.streams || {})
      .sort(SortStreams({sortStatus}))
      .map((stream, index) => [stream.objectId, index])
  );

  const datePresetLabel = DATE_RANGE_PRESET_OPTIONS.find(({value}) => value === datePreset)?.label.toLowerCase();
  const dateRangeLabel = FormatDateRangeLabel(datePreset, referenceDate);

  const refreshSelectedStatus = () =>
    Promise.all(selectedRecords.map(r => streamStatusStore.CheckStatus({objectId: r.objectId, slug: r.slug, update: true})));

  const openBatchModal = (op) => {
    streamModalStore.SetBatchModal({
      op,
      records: selectedRecords.map(r => streamStatusStore.streams[r.slug] ?? r),
      notifications,
      Callback: refreshSelectedStatus
    });
  };

  const batchActions = [
    {
      label: "Start",
      id: "start-batch-action",
      icon: IconPlayerPlay,
      onClick: () => openBatchModal("START"),
      disabled: selectedRecords.length === 0
    },
    {
      label: "Stop",
      id: "stop-batch-action",
      icon: IconPlayerStop,
      onClick: () => openBatchModal("STOP"),
      disabled: selectedRecords.length === 0
    },
    {
      label: "Restart",
      id: "restart-batch-action",
      icon: IconRefresh,
      onClick: () => openBatchModal("RESTART"),
      disabled: selectedRecords.length === 0
    },
    {
      label: "Deactivate",
      id: "deactivate-batch-action",
      icon: EndRecordingIcon,
      onClick: () => openBatchModal("DEACTIVATE"),
      disabled: selectedRecords.length === 0
    },
    {
      label: "Delete",
      id: "delete-batch-action",
      icon: IconTrash,
      onClick: () => streamModalStore.SetBatchModal({
        op: "DELETE",
        records: selectedRecords.map(r => streamStatusStore.streams[r.slug] ?? r),
        notifications,
        Callback: () => setSelectedRecords([])
      }),
      disabled: selectedRecords.length === 0
    },
    {
      label: "Duplicate",
      id: "duplicate-batch-action",
      icon: IconCopy,
      onClick: openDuplicate,
      disabled: selectedRecords.length !== 1
    },
    {
      label: "Edit Tags",
      id: "edit-tags-batch-action",
      icon: IconLabel,
      onClick: openEditTags,
      disabled: selectedRecords.length === 0
    }
  ];

  const hasGroups = Object.keys(streamGroupStore.groups || {}).length > 0;
  const groupActions = !hasGroups ? [] : [
    !streamGroupStore.allGroupsExpanded && {
      label: "Expand All",
      id: "expand-all-groups-action",
      icon: IconArrowsMaximize,
      onClick: () => streamGroupStore.ExpandAllGroups()
    },
    streamGroupStore.anyGroupExpanded && {
      label: "Collapse All",
      id: "collapse-all-groups-action",
      icon: IconArrowsMinimize,
      onClick: () => streamGroupStore.CollapseAllGroups()
    }
  ].filter(Boolean);

  return (
    <PageContainer
      title="Streams"
      titleRightSection={
        !showDateControls ? null :
        <Group gap={16} wrap="nowrap">
          <Popover opened={showDatePicker} onChange={opened => !opened && closeDatePicker()} withinPortal position="bottom-end">
            <Popover.Target>
              <Tooltip label="Select a date">
                <Button variant="subtle" color="elv-gray.6" px={12} onClick={toggleDatePicker}>
                  <Group gap={12} wrap="nowrap">
                    <CalendarMonthIcon size={16} color="elv-neutral.4" />
                    <Text fw={500} fz={16} c="elv-black.9" style={{whiteSpace: "nowrap"}}>{dateRangeLabel}</Text>
                  </Group>
                </Button>
              </Tooltip>
            </Popover.Target>
            <Popover.Dropdown>
              <DatePicker
                value={datePreset === "day" ? FormatDateFilter(referenceDate) : null}
                onChange={SelectDate}
                highlightToday
                classNames={{day: styles.datePickerDay}}
              />
            </Popover.Dropdown>
          </Popover>
          <Group gap={8} wrap="nowrap" align="center">
            <Tooltip label={`Previous ${datePresetLabel}`} disabled={datePreset === "all"}>
              <ActionIcon variant="subtle" color="elv-gray.6" disabled={datePreset === "all"} onClick={() => ShiftDate(-1)}>
                <IconChevronLeft size={24} />
              </ActionIcon>
            </Tooltip>
            <Tooltip label={`Next ${datePresetLabel}`} disabled={datePreset === "all"}>
              <ActionIcon variant="subtle" color="elv-gray.6" disabled={datePreset === "all"} onClick={() => ShiftDate(1)}>
                <IconChevronRight size={24} />
              </ActionIcon>
            </Tooltip>
          </Group>
          <Divider orientation="vertical" size={1} color="elv-gray.3" h={18} style={{alignSelf: "center"}} />
          <Button variant="outline" maw={80} miw={0} p="0 12px" onClick={SelectToday}>Today</Button>
          <Divider orientation="vertical" size={1} color="elv-gray.3" h={18} style={{alignSelf: "center"}} />
          <Select
            data={DATE_RANGE_PRESET_OPTIONS}
            value={datePreset}
            onChange={SelectDatePreset}
            allowDeselect={false}
            w={130}
          />
        </Group>
      }
    >
      <Actions
        actions={[
          {label: "Create", id: "create-action", variant: "filled", onClick: () => navigate("/streams/create")},
          {label: "Refresh", id: "refresh-action", variant: "outline", onClick: DebouncedRefresh}
        ]}
        searchValue={streamListStore.tableFilter}
        onSearchChange={OnSearchChange}
        tagOptions={streamListStore.allTags}
        tagFilter={streamListStore.activeTagFilter}
        onTagFilterChange={SetTagFilter}
      />
      <StatusSummaryBar
        tiles={STATUS_TILES}
        counts={streamListStore.statusTileCounts}
        selected={streamListStore.statusFilter}
        onChange={streamListStore.SetStatusFilter}
        loading={streamListStore.statusTilesLoading}
      />
      <TagFilterRow
        tags={streamListStore.allTags}
        selectedTags={streamListStore.activeTagFilter}
        onTagToggle={(tag) => {
          const current = streamListStore.tableTagFilter;
          SetTagFilter(
            current.includes(tag) ? current.filter(t => t !== tag) : [...current, tag]
          );
          setSelectedRecords([]);
        }}
        onClearAll={() => SetTagFilter([])}
      />

      <BatchActions
        selectedRecords={selectedRecords}
        allSelected={allSelected}
        selectAllDisabled={!streamListStore.streamsLoaded}
        SelectAll={() => setSelectedRecords(allSelected ? [] : records)}
        ClearSelection={() => setSelectedRecords([])}
        actions={batchActions}
        endActions={groupActions}
        summary={streamListStore.streamsLoaded ? `Showing ${records.length.toLocaleString()} of ${streamListStore.streamsTotal.toLocaleString()} streams` : null}
      />
      <StreamsTable
        records={records}
        groups={Object.values(streamGroupStore.groups || {})}
        expandedGroups={streamGroupStore.expandedGroups}
        onToggleGroup={ToggleGroup}
        onViewSummary={ViewGroupSummary}
        sortStatus={sortStatus}
        onSortStatusChange={streamListStore.SetSortStatus}
        streamOrder={streamOrder}
        selectedRecords={selectedRecords}
        onSelectedRecordsChange={setSelectedRecords}
        fetching={!streamListStore.streamsLoaded}
        onNameClick={objectId => navigate(`/streams/${objectId}`)}
        onLoadMore={() => streamListStore.LoadMoreStreamList()}
        hasMore={streamListStore.hasMoreStreams}
        loadingMore={streamListStore.loadingMoreStreams}
      />
      <DuplicateStreamModal
        opened={showDuplicateModal}
        onClose={closeDuplicate}
        records={selectedRecords}
      />
      <EditTagsModal
        opened={showEditTagsModal}
        onClose={closeEditTags}
        records={selectedRecords.map(r => streamStatusStore.streams[r.slug] ?? r)}
      />
    </PageContainer>
  );
});

export default Streams;
