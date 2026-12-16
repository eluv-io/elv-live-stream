# Stream lifecycle

A stream is a content object on the Eluvio Fabric. This covers creation, configuration (probing), the start/stop/reset operations, and the background status-polling loop that keeps `StreamStatusStore` in sync with fabric state.

## Creation

```mermaid
sequenceDiagram
    participant UI
    participant StreamEditStore
    participant FrameClient
    participant StreamStatusStore
    participant StreamDetailStore

    UI->>StreamEditStore: InitLiveStreamObject(url, encryption, configProfile, ...)
    StreamEditStore->>StreamEditStore: ParseLiveConfigData(...)
    StreamEditStore->>FrameClient: StreamCreate(libraryId, objectId, url, liveRecordingConfig, options)
    FrameClient-->>StreamEditStore: {objectId}
    StreamEditStore->>StreamStatusStore: CheckStatus({objectId})
    StreamEditStore->>StreamDetailStore: LoadStreamMetadata({objectId, libraryId})
    StreamEditStore->>StreamStatusStore: SetStream(slug, streamValue)
    StreamEditStore-->>UI: {objectId, slug}
```

`StreamCreate` options depend on `settingsStore.useContentGroup`:
- **Content group**: `groups: [siteId]`, `linkToSite: false`, fabric `tags` (`elv:media:live_stream` + `elv:media:live_stream:tag:<NAME>` per user tag) and `queryFields` (`asset_id` / `date` / `title_id`). The stream is found by the group query, never via a site link.
- **Legacy**: `linkToSite: true` (registers it under the site's `public/asset_metadata/live_streams`), no index data.

`DuplicateStream` is a variant: `CopyContentObject` → `CheckStatus` → `StreamCreate` (options only, no `liveRecordingConfig`) → `CheckStatus` → `LoadStreamMetadata` → `SetStream`.

## Configuration ("Check Stream" / probe)

Triggered by the "Check Stream" confirmation modal (`StreamModalStore.OP_MAP.CHECK`).

```mermaid
sequenceDiagram
    participant UI as "Check Stream" modal
    participant StreamEditStore
    participant FrameClient
    participant StreamStatusStore
    participant StreamDetailStore
    participant SettingsStore

    UI->>StreamEditStore: ConfigureStream({objectId})
    StreamEditStore->>FrameClient: EditContentObject → writeToken
    StreamEditStore->>StreamEditStore: strip input_stream_info / probe_info<br/>(forces re-probe)
    StreamEditStore->>FrameClient: StreamConfig(writeToken, liveRecordingConfig,<br/>finalize:false, fcTimeout:180)
    opt syncAudioToProbe (default true)
        StreamEditStore->>StreamEditStore: SyncAudioToProbe(writeToken, finalize:false)
    end
    StreamEditStore->>FrameClient: FinalizeContentObject("Apply live stream configuration")
    opt legacy (useContentGroup off)
        StreamEditStore->>SettingsStore: SaveStreamLink(objectId, slug)
    end
    StreamEditStore->>StreamStatusStore: CheckStatus
    StreamEditStore->>StreamDetailStore: LoadStreamMetadata
    StreamEditStore->>StreamStatusStore: SetStream(slug, {status, errors, warnings, quality, ...})
```

Errors are split into timeout vs. other for logging, then re-thrown either way.

## Start / Stop / Reset / Deactivate

All three of START / STOP / RESET share one fabric call, `StreamStartOrStopOrReset`, dispatched via `StreamStatusStore.OperateLRO`. Deactivate is a separate, non-fatal call.

**Stale-view guards.** Start/Stop/Restart/Deactivate from the confirm modal (`StreamModalStore`, single and batch) are refused while `streamStatusStore.isStatusStale` (see Status freshness below). Each op also re-checks the stream with a `fresh` `CheckStatus` (metadata read, never the cached tenant-query state) right before acting: `StartStream` inline, Stop/Restart/Deactivate via `StreamModalStore.VerifyStillReady`, which throws if the state no longer matches the op's ready statuses. `StartStream` never creates a new edge write token while one exists — that would orphan a possibly-live session.

```mermaid
flowchart TD
    Start([StartStream: slug]) --> CheckStatus["CheckStatus (fresh, update)"]
    CheckStatus --> State{state?}
    State -->|none: check failed| ThrowVerify[throw "Unable to verify"]
    State -->|unconfigured / uninitialized| Throw[throw "Stream not ready to start"]
    State -->|starting / running / stalled| ThrowActive[throw "already running"<br/>row updated]
    State -->|unreachable| ThrowUnreach[throw "node unreachable"]
    State -->|inactive / stopped| TokenCheck{edge write token?}
    TokenCheck -->|none| StartRecording[StreamStartRecording<br/>throws on response.error]
    TokenCheck -->|"yes, state stopped"| SetActive
    TokenCheck -->|"yes, other state"| ThrowToken[throw: unexpected state]
    StartRecording --> SetActive["_SetStreamActive(slug, active: true)"]
    SetActive --> Operate[OperateLRO op=START]
    Operate --> LRO[StreamStartOrStopOrReset<br/>op: start/stop/reset]
    LRO --> SetStream[SetStream: status = response.state]

    StopCall([Stop / Reset request]) --> Operate

    Deactivate([DeactivateStream]) --> StopRecording[StreamStopRecording]
    StopRecording --> SetInactive["_SetStreamActive(slug, active: false)"]
    SetInactive --> UpdateStream2[SetStream: status = response.state]
    StopRecording -.error: log only, no throw.-> UpdateStream2
```

## Status polling

`DataWrapper` drives a **recursive `setTimeout` loop** (not `setInterval`) at a 60s delay — the next poll is scheduled only after the previous one fully resolves, so a slow poll never stacks onto the next. Each cycle awaits `streamStatusStore.LoadAllStreamsStatus()` then `outputStore.LoadAllOutputsState()`.

`LoadAllStreamsStatus` is two-phase. `_ClassifyStreams` first does a cheap, fabric-node-free pass over every stream — a narrow `ContentObjectMetadata` read that mirrors the pre-bitcode branch of client-js `StreamStatus`: no `live_recording_config/url` → `unconfigured`; missing `live_recording` fabric/playout/recording config → `uninitialized`; no `live_recording/status/edge_write_token` (nor `fabric_config/edge_write_token`) → `inactive`. Those states are written directly. Only streams that still hold an edge write token are "active" and get the full `StreamStatus` call. `activeStreamSlugs` is rebuilt every poll, and nudged optimistically by `StartStream` (add) and `DeactivateStream` (remove) so the UI reacts before the next cycle; `_ReplaceStreams` prunes slugs dropped from the list.

On the content-group path, already-classified streams normally skip the metadata read; every `RECHECK_ALL_MS` (5 min) a full pass re-reads them all, so a stream started or stopped elsewhere is picked up without a reload. Manual "Refresh status" (`RefreshStatus`) forces that re-read.

**Overlapping calls.** Full passes are single-flight (`_fullPass`). A plain call made mid-pass awaits the in-flight pass. A forced call (`reload`: `RefreshStatus`, details-page Refresh), or any call after the list was replaced, awaits it and then runs one follow-up pass shared by every such caller (`_queuedFullPass`). Page-scoped passes (`slugs`) run alongside. `loadingStatus` is a count of running passes, so the spinner stays on until the last one ends.

**Status freshness.** A full pass (no `slugs`, list not replaced mid-pass) where at most half the fabric checks failed sets `lastStatusRefreshAt` (in memory). Cached query-state reads don't count as checks. `isStatusStale` = offline, or older than `STATUS_STALE_MS` (3 min) — measured from app start if no refresh has succeeded yet. `DataWrapper` ticks `now` every 15s, tracks `online`/`offline`, polls immediately when the tab becomes visible or comes back online, and catches up on entering a status page after Outputs/Settings. UI: `StatusFreshness` ("Status updated N min ago") on Streams, Monitor and stream details, and the confirm modal's `blockedMessage` disables confirm with a Refresh button.

`CheckStatus` stores `errors` / `warnings` / `quality` from the live-status response on each stream. `errors` and `warnings` are the LRO's `custom.errors` / `custom.warnings` — timestamped strings the fabric accumulates — and drive the Error Log UI (see the Error logs bullet in `CLAUDE.md`).

```mermaid
sequenceDiagram
    participant DataWrapper
    participant StreamStatusStore
    participant FrameClient

    loop every 60s (chained via setTimeout, not setInterval)
        DataWrapper->>StreamStatusStore: LoadAllStreamsStatus()
        alt full pass in flight
            StreamStatusStore-->>DataWrapper: await it (forced: then one shared follow-up pass)
        else
            StreamStatusStore->>StreamStatusStore: _statusPasses++ (loadingStatus)
            StreamStatusStore->>FrameClient: _ClassifyStreams: read local metadata per stream<br/>(LimitedMap, concurrency 15)
            FrameClient-->>StreamStatusStore: live_recording_config/url, live_recording/*/config,<br/>live_recording/status/edge_write_token
            StreamStatusStore->>StreamStatusStore: no token -> SetStream(status = unconfigured / uninitialized / inactive)<br/>token -> activeStreamSlugs.add(slug)
            StreamStatusStore->>FrameClient: CheckStatus per ACTIVE stream only<br/>(LimitedMap, concurrency 15)
            FrameClient-->>StreamStatusStore: {state, errors, warnings, quality, embedUrl}
            StreamStatusStore->>StreamStatusStore: SetStream per active slug
            StreamStatusStore->>StreamStatusStore: full pass and most checks ok -> lastStatusRefreshAt = now
            StreamStatusStore->>StreamStatusStore: _statusPasses-- (loadingStatus)
        end
        DataWrapper->>DataWrapper: outputStore.LoadAllOutputsState() (see output-lifecycle.md)
    end
```

## Status states

Defined in `STATUS_MAP`: `unconfigured`, `uninitialized`, `initialized`, `inactive`, `stopped`, `starting`, `running`, `stalled`, `degraded`, `unavailable`.

`StreamModalStore.BATCH_READY_STATUSES` governs which batch operations are enabled from which states:

| Operation | Ready from |
|---|---|
| START | `inactive`, `stopped` |
| STOP | `starting`, `running`, `stalled` |
| DEACTIVATE | `stopped` |
| DELETE | `inactive`, `uninitialized`, `unconfigured`, `initialized` |

## Key files

- `src/stores/streams/StreamEditStore.ts` — `InitLiveStreamObject` (creation)
- `src/stores/streams/StreamEditStore.ts` — `DuplicateStream`
- `src/stores/streams/StreamEditStore.ts` — `ConfigureStream`
- `src/stores/streams/StreamStatusStore.ts` — `StartStream`
- `src/stores/streams/StreamStatusStore.ts` — `OperateLRO` (shared START/STOP/RESET)
- `src/stores/streams/StreamStatusStore.ts` — `DeactivateStream`
- `src/stores/streams/StreamStatusStore.ts` — `LoadAllStreamsStatus` (classify + poll batch)
- `src/stores/streams/StreamListStore.ts` — `LoadStreamList` / `LoadMoreStreamList` (streams page), `LoadAllStreams` (unscoped set for stream pickers)
- `src/stores/streams/StreamStatusStore.ts` — `_ClassifyStreams` (cheap local-metadata classification)
- `src/stores/streams/StreamStatusStore.ts` — `_SetStreamActive` (active-poll set membership)
- `src/stores/streams/StreamStatusStore.ts` — `CheckStatus`
- `src/components/data-wrapper/DataWrapper.jsx` — polling loop scheduler, freshness clock, visibility/online handling
- `src/stores/streams/StreamModalStore.ts` — `AssertStatusFresh`, `staleStatusBlocked`, `VerifyStillReady`
- `src/components/status-freshness/` — `StatusFreshness`, `IsStreamStatusPath`
- `src/utils/constants.ts` — `STATUS_MAP`
- `src/utils/stream/stream.ts` — `LogEntries` / `LogSummary` (errors/warnings normalization)
- `src/components/modals/ErrorLogModal.jsx` — Error Log modal
- `src/stores/streams/StreamModalStore.ts` — `BATCH_READY_STATUSES`