import { useEffect, useState } from "react";
import { LUCI_HIDDEN_EVENT, loadLuciHidden, saveLuciHidden } from "../lib/luci";

/** Whether Luci is hidden on this device, kept in step across components (and tabs). */
export function useLuciHidden(): [boolean, (hidden: boolean) => void] {
  const [hidden, setHidden] = useState(loadLuciHidden);
  useEffect(() => {
    const sync = () => setHidden(loadLuciHidden());
    window.addEventListener(LUCI_HIDDEN_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(LUCI_HIDDEN_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  return [hidden, saveLuciHidden];
}
