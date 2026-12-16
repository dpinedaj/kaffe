import { useCallback, useEffect, useState } from "react";
import {
  THEME_EVENT,
  applyTheme,
  loadThemePref,
  resolveTheme,
  saveThemePref,
  systemPrefersDark,
  type ResolvedTheme,
  type ThemePref,
} from "../lib/theme";

/** Theme preference (System / Light / Dark) and the resolved theme; applies it to <html> and re-renders canvas/chart users on change. */
export function useTheme(): { pref: ThemePref; resolved: ResolvedTheme; setPref: (p: ThemePref) => void } {
  const [pref, setPrefState] = useState<ThemePref>(loadThemePref);
  const [dark, setDark] = useState(systemPrefersDark);
  const resolved = resolveTheme(pref, dark);

  useEffect(() => {
    const mq = window.matchMedia?.("(prefers-color-scheme: dark)");
    const onMq = () => setDark(systemPrefersDark());
    const onPref = () => setPrefState(loadThemePref());
    mq?.addEventListener("change", onMq);
    window.addEventListener(THEME_EVENT, onPref);
    window.addEventListener("storage", onPref);
    return () => {
      mq?.removeEventListener("change", onMq);
      window.removeEventListener(THEME_EVENT, onPref);
      window.removeEventListener("storage", onPref);
    };
  }, []);

  useEffect(() => {
    applyTheme(resolved);
  }, [resolved]);

  const setPref = useCallback((p: ThemePref) => saveThemePref(p), []);
  return { pref, resolved, setPref };
}
