import { useEffect, useState } from "react";
import { epochDay } from "./tour";

/** One midnight timer, with catch-up when a suspended app returns. No frame polling. */
export function useUtcDay() {
  const [day, setDay] = useState(() => epochDay(new Date()));
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const sync = () => {
      clearTimeout(timer);
      const now = new Date();
      const current = epochDay(now);
      setDay(current);
      timer = setTimeout(sync, (current + 1) * 86_400_000 - now.getTime());
    };
    const onVisible = () => { if (document.visibilityState === "visible") sync(); };
    sync();
    window.addEventListener("focus", sync);
    window.addEventListener("pageshow", sync);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", sync);
      window.removeEventListener("pageshow", sync);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);
  return day;
}