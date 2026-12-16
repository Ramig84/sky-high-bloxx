import { useEffect, useRef, useState } from "react";
import { signIn } from "./account";

/** Share one retryable sign-in request per control; never expose provider details. */
export function useSignInFeedback() {
  const pending = useRef(false);
  const mounted = useRef(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const start = async () => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true); setError("");
    try { await signIn(); }
    catch { if (mounted.current) setError("Couldn't sign in with Google. Check your connection and tap Sign in again."); }
    finally {
      pending.current = false;
      if (mounted.current) setBusy(false);
    }
  };
  return { start, busy, error };
}