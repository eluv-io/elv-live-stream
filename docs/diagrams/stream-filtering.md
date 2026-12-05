# Stream filtering (Streams + Monitor)

The Streams and Monitor pages narrow the loaded streams through the same stages: server-side scope (date, tags, paging) → client-side search/tags → **status tiles**. The `StatusSummaryBar` tiles (Total / Running / Inactive / Warning / Error / Degraded) are counted *before* the status filter, so a tile's count never depends on whether it's selected. Every number counts streams, never group rows.

## Tile rules

Tiles overlap: Warning / Error / Degraded come from the live status response (the LRO's `custom` block, read by `CheckStatus`), so they're only set on active streams and can coexist with Running. `stalled`, `starting` and `unreachable` match no tile but still count in Total.

| Tile | Matches |
|---|---|
| Running | `status === "running"` |
| Inactive | `status` ∈ `inactive`, `stopped`, `uninitialized`, `unconfigured` |
| Warning | `LogEntries(warnings)` non-empty |
| Error | `LogEntries(errors)` non-empty |
| Degraded | `quality` ∈ `degraded`, `severe` |

Selected tiles are OR'd; the status filter is AND'd with search, tags and date. No selection (Total active) matches everything.

## Streams page

```mermaid
flowchart TD
    A["Tenant query<br/>(content group: date + tag terms, paged 200/page by title_id)<br/>or site live_streams (legacy)"] --> B["streamStatusStore.streams<br/>(loaded pages only)"]
    A -- "paged: paging.items" --> T[tenantContentTotal]
    B --> C["streamsBeforeStatusFilter<br/>search (title/id/tags)<br/>+ tags on legacy path"]
    C --> D["statusTileCounts<br/>CountByTile"]
    D --> BAR[StatusSummaryBar]
    BAR -- "SetStatusFilter(keys)<br/>(drops hidden selected rows)" --> S[statusFilter]
    C --> E["filteredStreams<br/>MatchesTiles(statusFilter)"]
    S --> E
    E --> F["records (SortStreams)"]
    F --> G["BuildGroupedRows<br/>groups with no matching member disappear;<br/>badge = matching members"]
    F --> X["Showing X = records.length"]
    T --> Y{"hasMoreStreams?"}
    B --> Y
    Y -- yes --> Y1["of Y = max(paging.items, loaded)"]
    Y -- no --> Y2["of Y = loaded count"]
```

- Counts and the status filter cover **loaded pages only**; selecting a tile never forces a full load. "Load more" keeps working.
- Tiles show skeletons (`statusTilesLoading`) until streams are loaded and at least one has a status — content-group streams arrive without status. Polling doesn't bring the skeletons back.
- `statusFilter` is store-only (not persisted). CLEAR ALL clears tags only.
- Content-group inactive streams aren't re-read by the 60s poll, so a stream started elsewhere stays in Inactive until Refresh.

## Monitor page

```mermaid
flowchart TD
    A["LoadStreamList({scoped: false})<br/>every stream, no date, no paging"] --> B[streamStatusStore.streams]
    B --> C["streamsBeforeStatusFilter (local)<br/>search (title/id) + tags (StreamMatchesTag)"]
    C --> D[CountByTile] --> BAR[StatusSummaryBar]
    BAR -- "SetStatusFilter<br/>(drops hidden selected cards)" --> S["statusFilter (useState)"]
    C --> E["streams = MatchesTiles(statusFilter)"]
    S --> E
    E --> G[virtualized card grid]
    E --> X["Showing X of Y<br/>Y = loaded count"]
```

Monitor's filter, status selection and card selection are local `useState`, lost on navigation. Cards are selected via a checkbox shown on thumbnail hover (or when checked); batch actions come from the same `useStreamBatchActions` hook as Streams.

## Key files

- `src/stores/lib/streamStatusTiles.ts:30` — `STATUS_TILES`, `CountByTile`, `MatchesTiles`
- `src/components/table/status-summary-bar/StatusSummaryBar.jsx` — generic tile bar (tiles, counts, selected, onChange)
- `src/stores/streams/StreamListStore.ts:190` — `streamsBeforeStatusFilter`, `filteredStreams`, `statusTileCounts`, `statusTilesLoading`, `streamsTotal`
- `src/stores/streams/StreamListStore.ts:256` — `SetStatusFilter`
- `src/stores/streams/StreamListStore.ts:593` — `tenantContentTotal` from `paging.items`
- `src/pages/streams/Streams.jsx:213` — Streams bar + `BatchActions` summary
- `src/pages/monitor/Monitor.jsx:264` — Monitor filtering, selection, bar
- `src/pages/streams/useStreamBatchActions.jsx` — shared batch actions + modals
- `src/components/table/batch-actions/BatchActions.jsx:71` — `summary` slot
