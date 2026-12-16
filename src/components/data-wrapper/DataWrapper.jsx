import {useEffect, useRef} from "react";
import {useLocation} from "react-router-dom";
import {outputStore, streamStatusStore} from "@/stores/index.ts";
import {observer} from "mobx-react-lite";
import {IsStreamStatusPath} from "@/components/status-freshness/statusFreshness.js";

// Pages that skip the output state poll.
const NO_OUTPUT_STATE_PATHS = /^\/settings\/?$/;
const POLL_INTERVAL_MS = 60000;
const CLOCK_TICK_MS = 15000;

const DataWrapper = observer(({children}) => {
  const {pathname} = useLocation();
  const pathnameRef = useRef(pathname);
  pathnameRef.current = pathname;

  useEffect(() => {

    let canceled = false;
    let timeoutId;

    // LoadAllOutputsState (not LoadOutputs) is used here on purpose: it refreshes
    // each output's live state independently and merges it, mirroring
    // LoadAllStreamsStatus. LoadOutputs is a single all-or-nothing OutputsList call —
    // one thrown step leaves every output's connected_clients stale, which is why
    // the timer-driven refresh stopped updating while the initial load was fine.
    // The full list/config reload still happens on page mount and manual refresh.
    const Poll = async () => {
      if(IsStreamStatusPath(pathnameRef.current)) {
        try {
          await streamStatusStore.LoadAllStreamsStatus();
        } catch(error) {
          // eslint-disable-next-line no-console
          console.error("Unable to get stream status.", error);
        }
      }

      if(!NO_OUTPUT_STATE_PATHS.test(pathnameRef.current)) {
        try {
          await outputStore.LoadAllOutputsState();
        } catch(error) {
          // eslint-disable-next-line no-console
          console.error("Unable to get output state.", error);
        }
      }
    };

    // Recursive setTimeout, not setInterval: schedule the next poll only AFTER
    // the current one finishes. A full poll can exceed 60s, and setInterval
    // would stack a second poll onto the first.
    const Schedule = async () => {
      await Poll();
      if(!canceled) {
        timeoutId = setTimeout(Schedule, POLL_INTERVAL_MS);
      }
    };

    void Schedule();

    const clockId = setInterval(() => streamStatusStore.SetNow(), CLOCK_TICK_MS);

    // Background tabs throttle timers; catch up on return.
    const PollOnVisible = () => {
      if(document.visibilityState === "visible") {
        streamStatusStore.SetNow();
        void Poll();
      }
    };
    const HandleOffline = () => streamStatusStore.SetOffline(true);
    const HandleOnline = () => {
      streamStatusStore.SetOffline(false);
      void Poll();
    };

    streamStatusStore.SetOffline(typeof navigator !== "undefined" && navigator.onLine === false);
    document.addEventListener("visibilitychange", PollOnVisible);
    window.addEventListener("offline", HandleOffline);
    window.addEventListener("online", HandleOnline);

    return () => {
      canceled = true;
      clearTimeout(timeoutId);
      clearInterval(clockId);
      document.removeEventListener("visibilitychange", PollOnVisible);
      window.removeEventListener("offline", HandleOffline);
      window.removeEventListener("online", HandleOnline);
    };
  }, []);

  // Status isn't polled on Outputs/Settings; catch up on return.
  useEffect(() => {
    if(IsStreamStatusPath(pathname) && streamStatusStore.isStatusStale) {
      void streamStatusStore.LoadAllStreamsStatus();
    }
  }, [pathname]);

  return children;
});

export default DataWrapper;
