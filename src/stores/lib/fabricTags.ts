// Fabric tag helpers for content-group streams (user tags live as `elv:media:live_stream:tag:<NAME>`).
import {LIVE_STREAM_BASE_TAG, LIVE_STREAM_USER_TAG_PREFIX} from "@/utils/constants";

/** Fabric tag for a user tag name. */
export const FabricUserTag = (tag: string): string => `${LIVE_STREAM_USER_TAG_PREFIX}${tag}`;

/** User tag names carried by a fabric tag list; other tags are ignored. */
export const UserTagsFromFabricTags = (fabricTags: unknown): string[] => {
  if(!Array.isArray(fabricTags)) { return []; }
  return fabricTags
    .filter((tag): tag is string => typeof tag === "string" && tag.startsWith(LIVE_STREAM_USER_TAG_PREFIX))
    .map(tag => tag.slice(LIVE_STREAM_USER_TAG_PREFIX.length))
    .filter(Boolean);
};

/** Full replacement tag set: keeps non-app tags, ensures the base tag, and swaps in the given user tags. */
export const FabricTagsWithUserTags = ({current=[], userTags}: {current?: string[], userTags: string[]}): string[] => {
  const kept = (Array.isArray(current) ? current : []).filter(tag => !tag.startsWith(LIVE_STREAM_USER_TAG_PREFIX));
  return Array.from(new Set([LIVE_STREAM_BASE_TAG, ...kept, ...userTags.filter(Boolean).map(FabricUserTag)]));
};

/** Union of legacy metadata tags and fabric user tags, without duplicates. */
export const MergedStreamTags = ({metaTags, fabricTags}: {metaTags?: unknown, fabricTags?: unknown}): string[] => {
  const meta = Array.isArray(metaTags) ? metaTags.filter((tag): tag is string => typeof tag === "string" && !!tag) : [];
  return Array.from(new Set([...meta, ...UserTagsFromFabricTags(fabricTags)]));
};
