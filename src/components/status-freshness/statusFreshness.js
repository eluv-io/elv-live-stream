/** Relative age, e.g. "just now", "4 min ago", "2 hr ago". */
export const FormatStatusAge = (ms) => {
  const minutes = Math.floor(ms / 60000);
  if(minutes < 1) { return "just now"; }
  if(minutes < 60) { return `${minutes} min ago`; }
  return `${Math.floor(minutes / 60)} hr ago`;
};

// Pages that skip the stream status poll. Outputs shows input.status from its last OutputsList load instead.
const NO_STREAM_STATUS_PATHS = /^\/(outputs(\/[^/]+)?|settings)\/?$/;

export const IsStreamStatusPath = (pathname) => !NO_STREAM_STATUS_PATHS.test(pathname);
