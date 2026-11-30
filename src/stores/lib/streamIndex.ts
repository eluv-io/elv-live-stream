// Content-group index data: fabric tags and the asset_id/date/title_id query fields.
import {LIVE_STREAM_QUERY_FIELDS} from "@/utils/constants";

export type StreamQueryFieldKey = keyof typeof LIVE_STREAM_QUERY_FIELDS;

// Stream-side query field values; undefined leaves a field as is, "" removes it.
export type StreamQueryFields = Partial<Record<StreamQueryFieldKey, string>>;

const QUERY_FIELD_ENTRIES = Object.entries(LIVE_STREAM_QUERY_FIELDS) as [StreamQueryFieldKey, string][];

/** Single value of a query field (first entry for arrays); undefined if empty. */
export const QueryFieldValue = (fields: Record<string, unknown> | undefined, key: string): string | undefined => {
  const value = Array.isArray(fields?.[key]) ? (fields?.[key] as unknown[])[0] : fields?.[key];
  return value == null || value === "" ? undefined : String(value);
};

/** Stream fields (assetId/date/titleId) present in a query-field record. */
export const StreamFieldsFromQueryFields = (queryFields: Record<string, unknown> | undefined): StreamQueryFields => {
  const fields: StreamQueryFields = {};
  QUERY_FIELD_ENTRIES.forEach(([field, key]) => {
    const value = QueryFieldValue(queryFields, key);
    if(value !== undefined) { fields[field] = value; }
  });
  return fields;
};

/** Query-field record of the non-empty stream fields. */
export const QueryFieldsFromStream = (fields: StreamQueryFields): Record<string, string> =>
  Object.fromEntries(
    QUERY_FIELD_ENTRIES
      .filter(([field]) => fields[field])
      .map(([field, key]) => [key, fields[field] as string])
  );

/** `current` with the defined stream fields applied; "" removes a field, other query fields are kept. */
export const MergeQueryFields = (current: Record<string, unknown> | undefined, updates: StreamQueryFields): Record<string, unknown> => {
  const merged: Record<string, unknown> = {...(current || {})};
  QUERY_FIELD_ENTRIES.forEach(([field, key]) => {
    const value = updates[field];
    if(value === undefined) { return; }
    if(value === "") { delete merged[key]; } else { merged[key] = value; }
  });
  return merged;
};

/** An object's fabric tags; [] on failure. */
export const FetchFabricTags = async (client: any, objectId: string): Promise<string[]> => {
  const tags = await client.ContentObjectTags({objectId}).catch(() => []);
  return Array.isArray(tags) ? tags : [];
};

/** An object's fabric tags and raw query fields; empty on failure. Read-only: write paths must not swallow errors. */
export const FetchIndexData = async (client: any, objectId: string): Promise<{fabricTags: string[], queryFields: Record<string, unknown>}> => {
  const [fabricTags, queryFields] = await Promise.all([
    FetchFabricTags(client, objectId),
    client.ContentObjectQueryFields({objectId}).catch(() => ({}))
  ]);
  return {fabricTags, queryFields: queryFields || {}};
};
