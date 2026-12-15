export type StreamStatus = typeof STATUS_MAP[keyof typeof STATUS_MAP];
export type PlayoutFormat = typeof PLAYOUT_FORMAT_OPTIONS[number]["value"];

export const STATUS_MAP = {
  UNCONFIGURED: "unconfigured",
  UNINITIALIZED: "uninitialized",
  INITIALIZED: "initialized",
  INACTIVE: "inactive",
  STOPPED: "stopped",
  STARTING: "starting",
  RUNNING: "running",
  STALLED: "stalled",
  DEGRADED: "degraded",
  UNAVAILABLE: "unavailable",
  UNREACHABLE: "unreachable"
} as const;

export const DEFAULT_WATERMARK_TEXT = {
  "font_color": "white@0.5",
  "font_relative_height": 0.05,
  "shadow": true,
  "shadow_color": "black@0.5",
  "template": "PREPARED FOR $USERNAME - DO NOT DISTRIBUTE",
  "x": "(w-tw)/2",
  "y": "h-(4*lh)"
};

export const DEFAULT_WATERMARK_FORENSIC = {
  "algo": 6,
  "forensic_duration": 0,
  "forensic_start": "",
  "image_a": "",
  "image_b": "",
  "is_stub": true,
  "payload_bit_nb": 23,
  "wm_enabled": true
};

export const DEFAULT_WATERMARK_IMAGE = {
  "align_h": "right",
  "align_v": "top",
  "image": "PATH_TO_IMAGE",
  "wm_enabled": true
};

// Must match elv-client-js src/abr_profiles/playout_formats.js (enforced by constants.test.ts)
export const PLAYOUT_FORMAT_OPTIONS = [
  {value: "hls-clear", label: "HLS Clear"},
  {value: "hls-aes128", label: "HLS AES-128"},
  {value: "hls-sample-aes", label: "HLS Sample AES"},
  {value: "hls-fairplay", label: "HLS Fairplay"},
  {value: "hls-widevine-cenc", label: "HLS Widevine"},
  {value: "hls-playready-cenc", label: "HLS PlayReady"},
  {value: "dash-clear", label: "Dash Clear"},
  {value: "dash-widevine", label: "Dash Widevine"},
  // {value: "dash-playready-cenc", label: "Dash PlayReady"},
] as const;

// New streams' playback formats; also the Copy to VoD fallback when a stream has none
export const DEFAULT_PLAYOUT_FORMATS: PlayoutFormat[] = ["hls-clear", "dash-clear"];

export const QUALITY_MAP = {
  DEGRADED: "degraded",
  SEVERE: "severe",
  GOOD: "good"
} as const;

export const RECORDING_BITRATE_OPTIONS = [
  {label: "512 Kbps", value: 512000},
  {label: "384 Kbps", value: 384000},
  {label: "256 Kbps", value: 256000},
  {label: "192 Kbps", value: 192000},
  {label: "128 Kbps", value: 128000},
  {label: "48 Kbps", value: 48000}
];

export const RETENTION_OPTIONS = [
  {label: "1 Hour", value: "3600"},
  {label: "6 Hours", value: "21600"},
  {label: "1 Day", value: "86400"},
  {label: "1 Week", value: "604800"},
  {label: "1 Month", value: "2635200"},
  // {label: "Indefinitely", value: "indefinite"}
];

// Only MPEG-TS today; kept as a list so FMP4/CMAF can be added later.
export const ALTERNATE_TRANSCODE_PROTOCOLS = [
  {label: "MPEG-TS", value: "mpegts"}
];

export const RESOLUTION_OPTIONS = [
  {label: "360p", value: "360p"},
  {label: "480p", value: "480p"},
  {label: "720p", value: "720p"},
  {label: "1080p", value: "1080p"},
  {label: "2160p", value: "2160p"}
];

// Height/width per RESOLUTION_OPTIONS value (fabric DefaultABRLadder); written to xc_params.enc_height/enc_width.
export const RESOLUTION_DIMENSIONS: Record<string, {height: number, width: number}> = {
  "360p": {height: 360, width: 640},
  "480p": {height: 480, width: 854},
  "720p": {height: 720, width: 1280},
  "1080p": {height: 1080, width: 1920},
  "2160p": {height: 2160, width: 3840}
};

export const DVR_DURATION_OPTIONS = [
  {label: "10 Minutes", value: "600"},
  {label: "30 Minutes", value: "1800"},
  {label: "1 Hour", value: "3600"},
  {label: "2 Hours", value: "7200"},
  {label: "4 Hours", value: "14400"}
];

export const CONNECTION_TIMEOUT_OPTIONS = [
  {label: "10 Minutes", value: "600"},
  {label: "30 Minutes", value: "1800"},
  {label: "1 Hour", value: "3600"},
  {label: "4 Hours", value: "14400"}
];

export const RECONNECTION_TIMEOUT_OPTIONS = [
  {label: "No Reconnection", value: "-1"},
  {label: "10 Minutes", value: "600"},
  {label: "30 Minutes", value: "1800"},
  {label: "1 Hour", value: "3600"},
  {label: "4 Hours", value: "14400"}
];

// Failover reconnection timeout, stored as a Go-style duration on input.failover.after.
export const RTMP_URL_DESCRIPTION = "RTMP server and application, e.g. rtmps://a.rtmps.youtube.com/live2. The port defaults to 1935 for rtmp and 443 for rtmps. Don't include the stream key.";
export const RTMP_STREAM_KEY_DESCRIPTION = "The stream name published under the URL, typically the secret key issued by the platform.";

export const FAILOVER_TIMEOUT_OPTIONS = [5, 10, 15, 20].map(n => ({
  label: `${n} seconds`,
  value: `${n}s`
}));

export const STATUS_TEXT = {
  unconfigured: "Not Configured",
  uninitialized: "Uninitialized",
  initialized: "Initialized",
  inactive: "Inactive",
  stopped: "Stopped",
  starting: "Starting",
  running: "Running",
  stalled: "Stalled",
  terminating: "Terminating",
  unavailable: "Unavailable",
  unreachable: "Unreachable"
};

export const CODEC_TEXT = {
  h264: "H.264",
  h265: "H.265",
  hevc: "H.265",
  mpeg2video: "MPEG-2"
};

export const RECORDING_STATUS_TEXT = {
  EXPIRED: "Expired",
  PARTIALLY_AVAILABLE: "Partially Available",
  AVAILABLE: "Available"
} as const;

export const QUALITY_TEXT = {
  "good": "Good",
  "severe": "Severe",
  "degraded": "Degraded"
};

export const QUALITY_COLOR_MAP = {
  "good": "elv-green.5",
  "severe": "elv-red.4",
  "degraded": "elv-orange.6"
};

export const OUTPUT_TYPE_COLOR_MAP: Record<string, string> = {
  "RTP": "elv-violet.0",
  "TS": "elv-green.0",
  "SRT PUSH": "elv-pink.1",
  "SRT PULL": "elv-blue-gray.1",
  "UDP": "elv-green.1",
  "RTMP": "elv-yellow.1",
  "RTMPS": "elv-yellow.1"
};

export const SOURCE_PACKAGING_COLOR_MAP = {
  srt: "elv-blue-gray.1",
  rtp: "elv-violet.0",
  rtmp: "elv-yellow.1",
  ts: "elv-green.0",
  fmp4: "elv-orange.0"
};

export const AudioCodec = (value: string): string => {
  if(value === "aac") {
    return "aac";
  } else if(value === "mp3") {
    return "mp3";
  } else if(value === "mp2") {
    return "mp2";
  } else if(value?.includes("mp4a")) {
    return "mp4a";
  } else {
    return "--";
  }
};

export const RETENTION_TEXT: Record<string, string> = {
  3600: "1 Hour",
  21600: "6 Hours",
  86400: "1 Day",
  604800: "1 Week",
  2635200: "1 Month"
};

// Content-group streams: fabric tags and query fields
export const LIVE_STREAM_BASE_TAG = "elv:media:live_stream";
export const LIVE_STREAM_USER_TAG_PREFIX = "elv:media:live_stream:tag:";
export const LIVE_STREAM_QUERY_FIELDS = {assetId: "asset_id", date: "date", titleId: "title_id"} as const;

export const FABRIC_NODE_REGIONS = [
  {value: "na-east-north", label: "NA Northeast"},
  {value: "na-east-south", label: "NA Southeast"},
  {value: "na-west-north", label: "NA Northwest"},
  {value: "na-west-south", label: "NA Southwest"},
  {value: "eu-east-north", label: "EU Northeast"},
  {value: "eu-east-south", label: "EU Southeast"},
  {value: "eu-west-north", label: "EU Northwest"},
  {value: "eu-west-south", label: "EU Southwest"},
  {value: "as-east", label: "AS East"},
  {value: "au-east", label: "AU East"},
] as const;
