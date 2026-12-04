import {FormatTime} from "@/utils/formatters";
import {FABRIC_NODE_REGIONS} from "@/utils/constants";

export type DateRangePreset = "day" | "week" | "month" | "year" | "all";

export const DEFAULT_DATE_PRESET: DateRangePreset = "day";

export const DATE_RANGE_PRESET_OPTIONS: {value: DateRangePreset, label: string}[] = [
  {value: "day", label: "Day"},
  {value: "week", label: "Week"},
  {value: "month", label: "Month"},
  {value: "year", label: "Year"},
  {value: "all", label: "All"}
];

// Localized label for the date filter; "" for "all".
export const FormatDateRangeLabel = (preset: DateRangePreset, referenceDate: Date): string => {
  const locale = navigator.language;

  switch(preset) {
    case "day":
      return referenceDate.toLocaleDateString(locale, {year: "numeric", month: "long", day: "numeric"});

    case "week": {
      const [start, end] = GetDateRangePreset("week", referenceDate);
      if(!start || !end) { return ""; }
      return `${start.toLocaleDateString(locale, {month: "short", day: "numeric"})} – ${end.toLocaleDateString(locale, {month: "short", day: "numeric", year: "numeric"})}`;
    }

    case "month":
      return referenceDate.toLocaleDateString(locale, {year: "numeric", month: "long"});

    case "year":
      return String(referenceDate.getFullYear());

    default:
      return "";
  }
};

export const ShiftDateRangePreset = (preset: DateRangePreset, referenceDate: Date, direction: 1 | -1): Date => {
  const date = new Date(referenceDate);

  switch(preset) {
    case "day":
      date.setDate(date.getDate() + direction);
      break;

    case "week":
      date.setDate(date.getDate() + direction * 7);
      break;

    case "month":
      // Anchor to day 1 before shifting so a 31st/30th day never rolls the
      // month over (e.g. Aug 31 + 1 month would otherwise land on Oct 1).
      date.setDate(1);
      date.setMonth(date.getMonth() + direction);
      break;

    case "year":
      // Anchor to Jan 1 so a Feb 29 reference date never rolls into March.
      date.setMonth(0, 1);
      date.setFullYear(date.getFullYear() + direction);
      break;
  }

  return date;
};

export const GetDateRangePreset = (preset: DateRangePreset, referenceDate: Date = new Date()): [Date | null, Date | null] => {
  const now = referenceDate;
  const StartOfDay = (date: Date) => { const d = new Date(date); d.setHours(0, 0, 0, 0); return d; };
  const EndOfDay = (date: Date) => { const d = new Date(date); d.setHours(23, 59, 59, 999); return d; };

  switch(preset) {
    case "day":
      return [StartOfDay(now), EndOfDay(now)];

    case "week": {
      const start = new Date(now);
      start.setDate(now.getDate() - now.getDay());
      const end = new Date(start);
      end.setDate(start.getDate() + 6);
      return [StartOfDay(start), EndOfDay(end)];
    }

    case "month": {
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
      return [StartOfDay(start), EndOfDay(end)];
    }

    case "year": {
      const start = new Date(now.getFullYear(), 0, 1);
      const end = new Date(now.getFullYear(), 11, 31);
      return [StartOfDay(start), EndOfDay(end)];
    }

    case "all":
    default:
      return [null, null];
  }
};

export const SortTable = ({sortStatus, AdditionalCondition}: {sortStatus: {columnAccessor: string, direction: string}, AdditionalCondition?: (a: Record<string, any>, b: Record<string, any>) => number | undefined}) => {
  return (a, b) => {
    if(AdditionalCondition && typeof AdditionalCondition(a, b) !== "undefined") {
      return AdditionalCondition(a, b);
    }

    a = a[sortStatus.columnAccessor];
    b = b[sortStatus.columnAccessor];

    if(typeof a === "number" && typeof b === "number") {
      a = isNaN(a) ? 0 : a;
      b = isNaN(b) ? 0 : b;
    } else {
      a = typeof a === "string" ? a.trim().toLowerCase() : a ?? "";
      b = typeof b === "string" ? b.trim().toLowerCase() : b ?? "";
    }

    if(a === b) { return 0; }

    return (a < b ? -1 : 1) * (sortStatus.direction === "asc" ? 1 : -1);
  };
};

const EventTimestamp = (time?: string): number => {
  const parsed = time ? new Date(time).getTime() : NaN;
  return isNaN(parsed) ? Infinity : parsed;
};

/**
 * Sort function for the streams table: the active column, then date (newest first), event time (earliest first),
 * title, objectId. Without tie-breakers, ties (e.g. every row on a single-day view) fall back to server order.
 */
export const SortStreams = ({sortStatus}: {sortStatus: {columnAccessor: string, direction: string}}) => {
  const ByColumn = SortTable({sortStatus});
  const ByDate = SortTable({sortStatus: {columnAccessor: "date", direction: "desc"}});
  const ByTitle = SortTable({sortStatus: {columnAccessor: "title", direction: "asc"}});
  const ById = SortTable({sortStatus: {columnAccessor: "objectId", direction: "asc"}});

  return (a: Record<string, any>, b: Record<string, any>) =>
    ByColumn(a, b) ||
    ByDate(a, b) ||
    (EventTimestamp(a.eventTime) - EventTimestamp(b.eventTime) || 0) ||
    ByTitle(a, b) ||
    ById(a, b);
};

export const SanitizeUrl = ({url, removeQueryParams=[]}: {url?: string, removeQueryParams?: string[]}) : string => {
  if(!url) {
    return "";
  }

  try {
    const urlObject = new URL(url);
    urlObject.searchParams.delete("passphrase");
    removeQueryParams.forEach(param => {
      urlObject.searchParams.delete(param);
    });

    return urlObject.toString();
  } catch {
    // Only apply the regex fallback for strings that look like a URL (have a scheme).
    // Plain invalid strings (e.g. "not a valid url") should return false.
    if(!url.includes("://")) { return ""; }
    // Fallback for URLs with out-of-range ports (e.g. rtp://) that new URL() rejects
    const paramsToRemove = ["passphrase", ...removeQueryParams];
    return paramsToRemove.reduce((acc, param) => {
      return acc.replace(new RegExp(`([?&])${param}=[^&]*(&?)`, "g"), (_, prefix, suffix) => {
        return suffix ? prefix : "";
      });
    }, url);
  }
};

// srt_push output URLs use the srt:// scheme; every other output type's scheme
// matches its type name.
export const OutputUrlProtocol = (type?: string): string => type === "srt_push" ? "srt" : (type ?? "");

export const CheckExpiration = (date: number): boolean => {
  const today = new Date();
  const inputDate = new Date(date);

  inputDate.setHours(0, 0, 0, 0);
  today.setHours(0, 0, 0, 0);

  return inputDate < today;
};

interface RuntimeParams {
  startTime: number;
  endTime?: number;
  currentTimeMs: number;
  format: string;
  active: boolean;
}

export const Runtime = ({
  startTime,
  endTime,
  currentTimeMs,
  format="hh,mm,ss",
  active
}: RuntimeParams): string => {
  let time: string;

  if(!endTime && !active) {
    return "--";
  } else if(!endTime) {
    endTime = currentTimeMs;
  }

  if(!startTime) {
    time = "--";
  } else {
    time = FormatTime({
      milliseconds: endTime - startTime,
      format
    });
  }

  return time;
};

// Local-time YYYY-MM-DD, for date-range query filters (avoids the UTC day-shift of toISOString()).
export const FormatDateFilter = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

// Date-only strings pass through untouched (avoids the UTC day-shift); invalid dates are returned as-is.
export const FormatStreamDate = (date?: string): string => {
  if(!date) { return ""; }
  if(/^\d{4}-\d{2}-\d{2}$/.test(date)) { return date; }

  const parsed = new Date(date);
  return isNaN(parsed.getTime()) ? date : FormatDateFilter(parsed);
};

// Viewer's local time-of-day (e.g. "14:00"), from a stream's event time ISO string.
export const FormatStreamEventTime = (time?: string): string => {
  if(!time) { return ""; }

  const parsed = new Date(time);
  if(isNaN(parsed.getTime())) { return ""; }

  return parsed.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZoneName: "short"
  });
};

// Copy of elv-client-js's `slugify` (importing it adds ~24KB gzip to the entry chunk).
// Keep in sync with upstream: profile slugs are persisted, so drift orphans stream/profile associations.
export const slugify = (str?: string): string =>
  (str || "").toLowerCase().trim().replace(/ /g, "-").replace(/[^a-z0-9-]/g, "");

export const DeepEqual = (a: unknown, b: unknown): boolean => {
  if(a === b) { return true; }
  if(typeof a !== "object" || typeof b !== "object" || a === null || b === null) { return false; }
  if(Array.isArray(a) !== Array.isArray(b)) { return false; }

  const aKeys = Object.keys(a);
  const bKeys = Object.keys(b);
  return aKeys.length === bKeys.length &&
    aKeys.every(key => DeepEqual((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]));
};

// Fails fast on a hung call (e.g. permission-restricted object) so it can't block a concurrent batch.
export const WithTimeout = <T>(promise: Promise<T>, ms: number, label: string): Promise<T> =>
  Promise.race([
    promise,
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error(`Timed out after ${ms}ms: ${label}`)), ms)
    )
  ]);

export type OutputLocationType = "public" | "dedicated";

// `node` is always a node ID; `host` is the hostname a public pick came from, for matching the form's node list.
export interface OutputLocation {
  type?: OutputLocationType;
  geo?: string;
  node?: string;
  host?: string;
}

// Reads `custom.location`, falling back to legacy `description` (region slug or node id).
// Legacy outputs have no type, so it's inferred from `dedicatedNodeIds`; nothing saved reads as public/Automatic.
export const GetOutputLocation = (
  output?: {custom?: {location?: OutputLocation}, description?: string},
  dedicatedNodeIds: string[] = []
): {type: OutputLocationType, geo: string, node: string, host: string} => {
  const location = output?.custom?.location;
  if(location) {
    return {type: location.type ?? "public", geo: location.geo || "", node: location.node || "", host: location.host || ""};
  }

  const description = output?.description;
  if(!description) { return {type: "public", geo: "", node: "", host: ""}; }

  if(FABRIC_NODE_REGIONS.some(region => region.value === description)) {
    return {type: "public", geo: description, node: "", host: ""};
  }

  return {type: dedicatedNodeIds.includes(description) ? "dedicated" : "public", geo: "", node: description, host: ""};
};

// `custom` with `location` replaced (or dropped when empty); undefined if nothing is left.
export const WithOutputLocation = (custom: Record<string, any> | undefined, location: OutputLocation): Record<string, any> | undefined => {
  const {location: _previous, ...rest} = custom || {}; // eslint-disable-line no-unused-vars, @typescript-eslint/no-unused-vars
  const next = {
    ...rest,
    ...((location.type || location.geo || location.node || location.host) && {location: {
      ...(location.type && {type: location.type}),
      ...(location.geo && {geo: location.geo}),
      ...(location.node && {node: location.node}),
      ...(location.host && {host: location.host})
    }})
  };

  return Object.keys(next).length ? next : undefined;
};
