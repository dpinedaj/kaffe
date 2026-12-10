import { useI18n } from "../../i18n/LocaleContext";
import type { BrewMethod, StepMotion } from "../lib/brewCatalogue";
import { shape } from "./BrewIcon";

/**
 * A small ghost of the brewer with the hand motion of the current step animated on top
 * (CSS keyframes in index.css). Under `prefers-reduced-motion` the same SVG shows a static arrow diagram.
 */
export function TechniqueMotion({ motion, method, withTip = true }: { motion: StepMotion; method: BrewMethod; withTip?: boolean }) {
  const { t } = useI18n();
  const label = t(`motion.${motion}`);
  return (
    <div className="mt-2 flex items-center gap-3 rounded-xl bg-card2/60 p-2">
      <svg viewBox="0 0 48 48" className="h-[72px] w-[72px] shrink-0 text-white" role="img" aria-label={label} fill="none" strokeLinecap="round" strokeLinejoin="round">
        <Live motion={motion} method={method} dirs={{ n: t("motion.dirN"), s: t("motion.dirS"), e: t("motion.dirE"), w: t("motion.dirW") }} />
        <Static motion={motion} method={method} />
      </svg>
      <div className="min-w-0 text-[13px] leading-snug text-label">
        <div className="font-medium text-white">{label}</div>
        {withTip && <p>{t(`motion.tip.${motion}`)}</p>}
      </div>
    </div>
  );
}

function Ghost({ method, className = "" }: { method: BrewMethod; className?: string }) {
  return (
    <g className={className} stroke="currentColor" strokeWidth="1.6" opacity="0.4">
      {shape(method)}
    </g>
  );
}

function Live({ motion, method, dirs }: { motion: StepMotion; method: BrewMethod; dirs: { n: string; s: string; e: string; w: string } }) {
  const dot = { fill: "#0a84ff", stroke: "none" } as const;
  return (
    <g className="kaffe-live">
      {motion === "swirl" && <Ghost method={method} className="kaffe-swirl" />}
      {motion === "flip" && <Ghost method={method} className="kaffe-flip" />}
      {motion === "press" && (
        <>
          <Ghost method={method} />
          <g className="kaffe-press" stroke="#0a84ff" strokeWidth="2.4">
            <path d="M24 4v8M18 4h12" />
          </g>
        </>
      )}
      {(motion === "stir-ns-ew" || motion === "spiral" || motion === "center") && <Ghost method={method} />}
      {motion === "stir-ns-ew" && (
        <>
          <g fontSize="5" fill="currentColor" stroke="none" textAnchor="middle" opacity="0.8">
            <text x="24" y="6">{dirs.n}</text>
            <text x="24" y="46">{dirs.s}</text>
            <text x="5" y="26">{dirs.w}</text>
            <text x="43" y="26">{dirs.e}</text>
          </g>
          <g className="kaffe-stir">
            <circle cx="24" cy="25" r="2.6" {...dot} />
          </g>
        </>
      )}
      {motion === "spiral" && (
        <g className="kaffe-spiral">
          <circle cx="24" cy="24" r="2.4" {...dot} />
        </g>
      )}
      {motion === "center" && (
        <g className="kaffe-center">
          <circle cx="24" cy="20" r="2.4" {...dot} />
        </g>
      )}
    </g>
  );
}

/** Reduced motion: the same idea as arrows. */
function Static({ motion, method }: { motion: StepMotion; method: BrewMethod }) {
  const arrow = { stroke: "#0a84ff", strokeWidth: 1.8 } as const;
  return (
    <g className="kaffe-static">
      <Ghost method={method} />
      {motion === "swirl" && <path {...arrow} d="M34 14a12 12 0 1 0 4 10M38 24l-3-4M38 24l4-3" />}
      {motion === "stir-ns-ew" && <path {...arrow} d="M24 8v32M20 12l4-4 4 4M20 36l4 4 4-4M8 24h32M12 20l-4 4 4 4M36 20l4 4-4 4" />}
      {motion === "spiral" && <path {...arrow} d="M24 24c2-2 4 0 3 3s-6 3-7-1 4-8 9-6 6 10 0 13" />}
      {motion === "center" && <path {...arrow} d="M24 6v16M20 18l4 4 4-4" />}
      {motion === "press" && <path {...arrow} d="M24 4v14M20 14l4 4 4-4" />}
      {motion === "flip" && <path {...arrow} d="M12 20a14 14 0 0 1 24 0M36 14v6h-6M36 28a14 14 0 0 1-24 0M12 34v-6h6" />}
    </g>
  );
}
