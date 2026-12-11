const AUTOSTART_KEY = "kaffe.scale.autostart";

export function loadScaleAutoStart(): boolean {
  try {
    return localStorage.getItem(AUTOSTART_KEY) === "on";
  } catch {
    return false;
  }
}

export function saveScaleAutoStart(on: boolean): void {
  try {
    localStorage.setItem(AUTOSTART_KEY, on ? "on" : "off");
  } catch {
    /* private mode */
  }
}
