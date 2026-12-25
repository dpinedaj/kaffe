import { useCallback, useEffect, useState } from "react";
import {
  THEME_EVENT,
  applyTheme,
  dropUnsaved,
  loadColourStyle,
  loadThemePref,
  resolveTheme,
  saveColourStyle,
  saveThemePref,
  systemPrefersDark,
  type ColourStyle,
  type ResolvedTheme,
  type ThemePref,
} from "../lib/theme";

/**
 * Theme preference (System / Light / Dark), the resolved theme and the colour style; applies them to <html> and re-renders
 * canvas/chart users on change.
 */
export function useTheme(): {
  pref: ThemePref;
  resolved: ResolvedTheme;
  setPref: (p: ThemePref) => void;
  style: ColourStyle;
  setStyle: (s: ColourStyle) => void;
} {
  const [pref, setPrefState] = useState<ThemePref>(loadThemePref);
  const [style, setStyleState] = useState<ColourStyle>(loadColourStyle);
  const [dark, setDark] = useState(systemPrefersDark);
  const resolved = resolveTheme(pref, dark);

  useEffect(() => {
    const mq = window.matchMedia?.("(prefers-color-scheme: dark)");
    const onMq = () => setDark(systemPrefersDark());
    const onPref = () => {
      setPrefState(loadThemePref());
      setStyleState(loadColourStyle());
    };
    const onStorage = (e: StorageEvent) => {
      dropUnsaved(e.key);
      onPref();
    };
    mq?.addEventListener("change", onMq);
    window.addEventListener(THEME_EVENT, onPref);
    window.addEventListener("storage", onStorage);
    return () => {
      mq?.removeEventListener("change", onMq);
      window.removeEventListener(THEME_EVENT, onPref);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  useEffect(() => {
    applyTheme(resolved, style);
  }, [resolved, style]);

  const setPref = useCallback((p: ThemePref) => saveThemePref(p), []);
  const setStyle = useCallback((s: ColourStyle) => saveColourStyle(s), []);
  return { pref, resolved, setPref, style, setStyle };
}
