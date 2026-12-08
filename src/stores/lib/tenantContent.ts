// TenantContent query helpers: filter building, paging, and mapping query versions to StreamInfo.
import {FormatDateFilter} from "@/utils/helpers";
import {LIVE_STREAM_QUERY_FIELDS, STATUS_MAP, type StreamStatus} from "@/utils/constants";
import {FabricUserTag, MergedStreamTags} from "@/stores/lib/fabricTags";
import {QueryFieldValue, StreamFieldsFromQueryFields} from "@/stores/lib/streamIndex";
import {DeriveSourceAndPackaging, StreamMetadata} from "@/utils/stream/stream";
import type {StreamInfo} from "@/stores/TenantStore";

export type StreamListData = Pick<StreamMetadata, "title" | "display_title" | "originUrl" | "source" | "packaging" | "inputCfg" | "ladderSpecs" | "tags" | "date" | "eventTime"> & {
  configured: boolean;
};

export interface TenantContentVersion {
  id: string;
  hash: string;
  type: string;
  object_version: number;
  qlib_id?: string;
  error: string;
  query_fields?: Record<string, unknown>;
  tags?: string[];
  meta?: Record<string, any>;
}

export interface TenantContentPaging {
  start?: number;
  limit?: number;
  total?: number;
  items?: number;
  pages?: number;
  next?: number | null;
  more?: boolean;
}

export const TENANT_CONTENT_PAGE_SIZE = 200;

// Paged streams-page queries sort by title_id so a group's members land on the same page (the table re-sorts client-side).
// The fabric drops objects without the field from a query sorted by it.
export const TENANT_CONTENT_SORT_BY = LIVE_STREAM_QUERY_FIELDS.titleId;

// Index data returned with each version: query fields (the Fabric default) plus fabric tags.
export const TENANT_CONTENT_INCLUDE = ["fields", "tags"];

// Meta paths needed to build StreamInfo from a tenant query version without a per-object fetch.
export const TENANT_CONTENT_SELECT = [
  "public/name",
  "public/asset_metadata/display_title",
  "public/asset_metadata/tags",
  "public/asset_metadata/date",
  "public/asset_metadata/time",
  "live_recording/recording_config/recording_params/xc_params/input_cfg",
  "live_recording/recording_config/recording_params/ladder_specs",
  "live_recording_config/url",
  "live_recording_config/recording_config/input_cfg",
  "live_recording/fabric_config/edge_write_token",
  "live_recording/fabric_config/ingress_node_api",
  "live_recording/playout_config",
  "live_recording/recording_config"
];

// Meta paths LocalStateFromMeta reads.
export const LOCAL_STATE_SELECT = [
  "live_recording_config/url",
  "live_recording/fabric_config/ingress_node_api",
  "live_recording/fabric_config/edge_write_token",
  "live_recording/playout_config",
  "live_recording/recording_config"
];

export interface LocalStateResult {
  state?: StreamStatus;
  edgeWriteToken?: string;
}

/**
 * Mirrors client-js StreamStatus: no url -> unconfigured; missing fabric/playout/recording
 * config -> uninitialized; no fabric edge write token -> inactive; otherwise active (token returned).
 */
export const LocalStateFromMeta = (meta: Record<string, any> | undefined): LocalStateResult => {
  const liveRecording = meta?.live_recording;

  if(!meta?.live_recording_config?.url) { return {state: STATUS_MAP.UNCONFIGURED}; }

  if(
    !liveRecording?.fabric_config?.ingress_node_api ||
    !liveRecording?.playout_config ||
    !liveRecording?.recording_config
  ) {
    return {state: STATUS_MAP.UNINITIALIZED};
  }

  const edgeWriteToken = liveRecording.fabric_config.edge_write_token;

  return edgeWriteToken ? {edgeWriteToken} : {state: STATUS_MAP.INACTIVE};
};

/** Streams-list fields from a metadata subtree (per-object fetch or the tenant query's `meta`). */
export const StreamListDataFromMeta = (meta: Record<string, any> | undefined): StreamListData => {
  const url = meta?.live_recording_config?.url;
  const inputCfg =
    meta?.live_recording?.recording_config?.recording_params?.xc_params?.input_cfg ??
    meta?.live_recording_config?.recording_config?.input_cfg;
  const {source, packaging} = DeriveSourceAndPackaging({url, inputCfg});

  return {
    title: meta?.public?.name,
    display_title: meta?.public?.asset_metadata?.display_title,
    tags: meta?.public?.asset_metadata?.tags ?? [],
    originUrl: url,
    source,
    packaging,
    inputCfg,
    ladderSpecs: meta?.live_recording?.recording_config?.recording_params?.ladder_specs,
    configured: !!meta?.live_recording?.recording_config?.recording_params?.xc_params?.input_cfg,
    date: meta?.public?.asset_metadata?.date,
    eventTime: meta?.public?.asset_metadata?.time
  };
};

/** StreamInfo fields from a TENANT_CONTENT_SELECT metadata subtree, with `queryMainMeta` cached for the first status read. */
export const StreamInfoFromMeta = (meta: Record<string, any>): Partial<StreamInfo> => {
  const info: Partial<StreamInfo> = {};
  const listData = StreamListDataFromMeta(meta);
  if(listData.title != null) { info.title = listData.title; }
  if(listData.display_title != null) { info.display_title = listData.display_title; }
  if(listData.tags?.length) { info.tags = listData.tags; }
  if(listData.originUrl != null) { info.originUrl = listData.originUrl; }
  if(listData.source?.length) { info.source = listData.source; }
  if(listData.packaging?.length) { info.packaging = listData.packaging; }
  if(listData.date != null) { info.date = listData.date; }
  if(listData.eventTime != null) { info.eventTime = listData.eventTime; }
  // inputCfg isn't on StreamInfo's type; _EnrichStreams attaches it the same way.
  if(listData.inputCfg != null) { (info as any).inputCfg = listData.inputCfg; }
  if(listData.ladderSpecs != null) { (info as any).ladderSpecs = listData.ladderSpecs; }
  (info as any).configured = listData.configured;

  const {live_recording_config, live_recording} = meta;
  info.queryMainMeta = {live_recording_config, live_recording};

  return info;
};

/** StreamInfo from a tenant query version: query fields win for date/title/asset; tags merge metadata + fabric tags. */
export const StreamInfoFromTenantVersion = (version: TenantContentVersion): Partial<StreamInfo> => {
  const name = QueryFieldValue(version.query_fields, "name");

  const info: Partial<StreamInfo> = {
    versionHash: version.hash,
    ...(version.meta ? StreamInfoFromMeta(version.meta) : {})
  };
  if(version.qlib_id) { info.libraryId = version.qlib_id; }

  if(name != null) {
    info.name = name;
    if(info.title == null) { info.title = name; }
  }

  Object.assign(info, StreamFieldsFromQueryFields(version.query_fields));

  const tags = MergedStreamTags({metaTags: info.tags, fabricTags: version.tags});
  if(tags.length) { info.tags = tags; } else { delete info.tags; }

  return info;
};

/**
 * OR'd TenantContent terms matching streams carrying any of the given fabric user tags.
 * `:in:` splits on commas with no escape, so a tag containing one gets its own `eq` term.
 */
export const UserTagsTerms = (tags: string[]): string[] => {
  const listable = tags.filter(tag => !tag.includes(","));
  const eqTerm = (tag: string) => `tag:eq:${FabricUserTag(tag)}`;
  const terms = tags.filter(tag => tag.includes(",")).map(eqTerm);
  if(listable.length === 1) { terms.unshift(eqTerm(listable[0])); }
  if(listable.length > 1) { terms.unshift(`tag:in:${listable.map(FabricUserTag).join(",")}`); }
  return terms;
};

/** TenantContent filter for a site, with an optional date range (`date` query field) and extra AND'd terms. */
export const TenantContentFilter = (siteId: string, dateRange?: [Date | null, Date | null], terms: string[] = []): string[] => {
  const [startDate, endDate] = dateRange || [null, null];
  const dateField = `qf.${LIVE_STREAM_QUERY_FIELDS.date}`;
  const filter = [`group:eq:${siteId}`, ...terms];

  if(startDate && endDate && FormatDateFilter(startDate) === FormatDateFilter(endDate)) {
    filter.push(`${dateField}:eq:${FormatDateFilter(startDate)}`);
  } else {
    if(startDate) { filter.push(`${dateField}:ge:${FormatDateFilter(startDate)}`); }
    if(endDate) { filter.push(`${dateField}:le:${FormatDateFilter(endDate)}`); }
  }

  return filter;
};

/**
 * Start index of the next page, or null when none are left.
 * The paging shape has varied (next / more / pages / total), so each is checked, then "was this page full?".
 */
export const NextTenantPageStart = ({paging, start, received, limit}: {paging?: TenantContentPaging, start: number, received: number, limit: number}): number | null => {
  const nextStart = start + limit;

  if(paging) {
    if(paging.next != null) { return paging.next > start ? paging.next : null; }
    if(paging.more === true) { return nextStart; }
    if(paging.more === false) { return null; }
    if(typeof paging.pages === "number" && limit > 0) {
      return Math.floor(start / limit) + 1 < paging.pages ? nextStart : null;
    }
    if(typeof paging.total === "number") { return nextStart < paging.total ? nextStart : null; }
  }

  return received >= limit && received > 0 ? nextStart : null;
};
