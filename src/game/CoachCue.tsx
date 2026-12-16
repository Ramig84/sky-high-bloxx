import { useEffect, useState } from "react";
import { COACH_COPY, CUE_LEAVE_MS, CUE_SECONDS, type CoachCue as Cue } from "./coaching";

/** One painted-paper tip above the bottom counters. It never takes touches, so taps still drop floors. */
export function CoachCue({ cue, held, released, onDone }: { cue: Cue; held: boolean; released: boolean; onDone: (cue: Cue) => void }) {
  const [leaving, setLeaving] = useState(false);
  // The drop tip waits for the first release; every other tip stays readable for a fixed time while play runs.
  const ending = cue === "drop" ? released : false;
  useEffect(() => {
    if (held || leaving) return;
    if (ending) { setLeaving(true); return; }
    if (cue === "drop") return;
    const timer = window.setTimeout(() => setLeaving(true), CUE_SECONDS * 1000);
    return () => window.clearTimeout(timer);
  }, [cue, held, ending, leaving]);
  useEffect(() => {
    if (!leaving) return;
    const timer = window.setTimeout(() => onDone(cue), CUE_LEAVE_MS);
    return () => window.clearTimeout(timer);
  }, [leaving, cue, onDone]);
  if (held) return null;
  const copy = COACH_COPY[cue];
  return (
    <div className="coach-cue" role="status" aria-live="polite" data-cue={cue} data-leaving={leaving ? "" : undefined}>
      <strong>{copy.title}</strong>
      <span>{copy.body}</span>
    </div>
  );
}
