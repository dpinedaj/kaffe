import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { ScaleProvider } from "./brew/hooks/useScale";
import { LocaleProvider } from "./i18n/LocaleContext";
import "./index.css";
import { initKeyboardInset } from "./shared/lib/keyboard";
import { initPwa } from "./shared/lib/pwa";

// iOS Safari only applies :active on touch when the page has a touch listener; the press feedback in index.css needs it.
document.addEventListener("touchstart", () => {}, { passive: true });

initPwa();
initKeyboardInset();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <LocaleProvider>
      <ScaleProvider>
        <App />
      </ScaleProvider>
    </LocaleProvider>
  </StrictMode>,
);
