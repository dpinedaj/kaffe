import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { ScaleProvider } from "./brew/hooks/useScale";
import { LocaleProvider } from "./i18n/LocaleContext";
import "./index.css";
import { initPwa } from "./shared/lib/pwa";

initPwa();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <LocaleProvider>
      <ScaleProvider>
        <App />
      </ScaleProvider>
    </LocaleProvider>
  </StrictMode>,
);
