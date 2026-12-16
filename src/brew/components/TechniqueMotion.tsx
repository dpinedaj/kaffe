import { useI18n } from "../../i18n/LocaleContext";
import type { BrewMethod, StepMotion } from "../lib/brewCatalogue";
import { shape } from "./BrewIcon";

/**
 * A small ghost of the brewer (side view; pour and stir patterns from above) with the hand motion of the current step animated on top
 * (CSS keyframes in index.css). Under `prefers-reduced-motion` the same SVG shows a static arrow diagram.
 */
export function TechniqueMotion({ motion, method, withTip = true }: { motion: StepMotion; method: BrewMethod; withTip?: boolean }) {
  const { t } = useI18n();
  const label = t(`motion.${motion}`);
  return (
    <div className="mt-2 flex items-center gap-3 rounded-xl bg-card2/60 p-2">
      <div className="flex shrink-0 flex-col items-center">
        <svg viewBox="0 0 48 48" className="h-[72px] w-[72px] text-fg" role="img" aria-label={label} fill="none" strokeLinecap="round" strokeLinejoin="round">
          <Live motion={motion} method={method} dirs={{ n: t("motion.dirN"), s: t("motion.dirS"), e: t("motion.dirE"), w: t("motion.dirW") }} />
          <Static motion={motion} method={method} />
        </svg>
        {(motion === "spiral" || motion === "stir-ns-ew" || motion === "stir-round") && <span className="text-[10px] leading-none text-muted">{t("motion.fromAbove")}</span>}
      </div>
      <div className="min-w-0 text-[13px] leading-snug text-label">
        <div className="font-medium text-fg">{label}</div>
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

/** Pour and stir patterns are seen from above: the brewer's rim, the coffee bed and the centre. */
function TopView({ trail = false }: { trail?: boolean }) {
  return (
    <g stroke="currentColor" fill="none">
      <circle cx="24" cy="24" r="16" strokeWidth="1.6" opacity="0.4" />
      <circle cx="24" cy="24" r="12.5" strokeWidth="1" strokeDasharray="2 2" opacity="0.3" />
      <circle cx="24" cy="24" r="1" fill="currentColor" stroke="none" opacity="0.4" />
      {trail && <path d="M24 24c2-2 4 0 3 3s-6 3-7-1 4-8 9-6 6 10 0 13" stroke="var(--color-accent-ink)" strokeWidth="1" opacity="0.25" />}
    </g>
  );
}

function Live({ motion, method, dirs }: { motion: StepMotion; method: BrewMethod; dirs: { n: string; s: string; e: string; w: string } }) {
  const dot = { fill: "var(--color-accent-ink)", stroke: "none" } as const;
  return (
    <g className="kaffe-live">
      {motion === "swirl" && <Ghost method={method} className="kaffe-swirl" />}
      {motion === "flip" && <Ghost method={method} className="kaffe-flip" />}
      {motion === "press" && (
        <>
          <Ghost method={method} />
          <g className="kaffe-press" stroke="var(--color-accent-ink)" strokeWidth="2.4">
            <path d="M24 4v8M18 4h12" />
          </g>
        </>
      )}
      {motion === "center" && <Ghost method={method} />}
      {(motion === "stir-ns-ew" || motion === "spiral") && <TopView trail={motion === "spiral"} />}
      {motion === "stir-ns-ew" && (
        <>
          <g fontSize="5" fill="currentColor" stroke="none" textAnchor="middle" opacity="0.8">
            <text x="24" y="5.5">{dirs.n}</text>
            <text x="24" y="46.5">{dirs.s}</text>
            <text x="3.5" y="25.8">{dirs.w}</text>
            <text x="44.5" y="25.8">{dirs.e}</text>
          </g>
          <g className="kaffe-stir">
            <circle cx="24" cy="24" r="2.6" {...dot} />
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
      {motion === "stir-round" && (
        <>
          <TopView />
          <circle cx="24" cy="24" r="6" stroke="var(--color-accent-ink)" strokeWidth="1" strokeDasharray="2 2" opacity="0.3" />
          <g className="kaffe-orbit" stroke="var(--color-accent-ink)">
            <path d="M30 24h12" strokeWidth="2" />
            <ellipse cx="30" cy="24" rx="3" ry="2.2" fill="var(--color-accent-ink)" stroke="none" />
          </g>
        </>
      )}
      {motion === "break" && (
        <>
          <Ghost method={method} />
          <path d="M14 20h20" stroke="currentColor" strokeWidth="1.4" strokeDasharray="3 2" opacity="0.6" />
          <g className="kaffe-sink" fill="var(--color-accent-ink)" stroke="none">
            <circle cx="19" cy="18" r="1.2" />
            <circle cx="24" cy="19" r="1.2" />
            <circle cx="29" cy="18" r="1.2" />
          </g>
          <g className="kaffe-break" stroke="var(--color-accent-ink)">
            <path d="M24 2v14" strokeWidth="2" />
            <ellipse cx="24" cy="18" rx="2.6" ry="3" fill="var(--color-accent-ink)" stroke="none" />
          </g>
        </>
      )}
      {motion === "skim" && (
        <>
          <Ghost method={method} />
          <path d="M14 22h20" stroke="currentColor" strokeWidth="1.2" strokeDasharray="1 2.5" opacity="0.6" />
          <Spoon className="kaffe-skim" />
          <g transform="translate(48 0) scale(-1 1)">
            <Spoon className="kaffe-skim" />
          </g>
        </>
      )}
      {(motion === "open" || motion === "close") && (
        <>
          <Ghost method={method} />
          <g className={motion === "open" ? "kaffe-valve-open" : "kaffe-valve-close"} stroke="var(--color-accent-ink)" strokeWidth="2.4">
            <path d="M14 42h20" />
          </g>
          <g className={motion === "open" ? "kaffe-drain" : "kaffe-drain-stop"} fill="var(--color-accent-ink)" stroke="none">
            <circle cx="24" cy="44" r="1.4" />
          </g>
        </>
      )}
      {motion === "remove" && (
        <>
          <Ghost method={method} className="kaffe-lift" />
          <HeatBase method={method} />
        </>
      )}
      {motion === "decant" && (
        <>
          <g transform="translate(-6 -6) scale(0.8)">
            <Ghost method={method} className="kaffe-tilt" />
          </g>
          <g stroke="currentColor" strokeWidth="1.6" opacity="0.5">
            <path d="M30 36h12l-2 9h-8z" />
          </g>
          <g className="kaffe-center" fill="var(--color-accent-ink)" stroke="none">
            <circle cx="36" cy="30" r="1.6" />
          </g>
        </>
      )}
    </g>
  );
}

/** A spoon seen from the side at the surface: handle up-left, bowl at the water line. */
function Spoon({ className }: { className: string }) {
  return (
    <g className={className} stroke="var(--color-accent-ink)">
      <path d="M2 10l8 10" strokeWidth="2" />
      <ellipse cx="11" cy="21.5" rx="3" ry="2" fill="var(--color-accent-ink)" stroke="none" />
    </g>
  );
}

/** The surface a brewer stands on; a flame under the pot for the heated brewers (moka, siphon). */
function HeatBase({ method }: { method: BrewMethod }) {
  const heated = method === "moka" || method === "siphon";
  return (
    <g stroke="currentColor" opacity="0.5">
      <path d="M8 45h32" strokeWidth="1.4" />
      {heated && <path d="M20 44c-2-3 2-4 1-7 3 2 4 5 3 7m2 0c-1-2 1-3 1-5 2 1 3 3 2 5" stroke="var(--color-orange)" strokeWidth="1.4" opacity="1" />}
    </g>
  );
}

/** Reduced motion: the same idea as arrows. */
function Static({ motion, method }: { motion: StepMotion; method: BrewMethod }) {
  const arrow = { stroke: "var(--color-accent-ink)", strokeWidth: 1.8 } as const;
  return (
    <g className="kaffe-static">
      {motion === "spiral" || motion === "stir-ns-ew" || motion === "stir-round" ? <TopView /> : <Ghost method={method} />}
      {motion === "swirl" && <path {...arrow} d="M34 14a12 12 0 1 0 4 10M38 24l-3-4M38 24l4-3" />}
      {motion === "stir-ns-ew" && <path {...arrow} d="M24 12v24M20 16l4-4 4 4M20 32l4 4 4-4M12 24h24M16 20l-4 4 4 4M32 20l4 4-4 4" />}
      {motion === "spiral" && <path {...arrow} d="M24 24c2-2 4 0 3 3s-6 3-7-1 4-8 9-6 6 10 0 13" />}
      {motion === "center" && <path {...arrow} d="M24 6v16M20 18l4 4 4-4" />}
      {motion === "press" && <path {...arrow} d="M24 4v14M20 14l4 4 4-4" />}
      {motion === "stir-round" && <path {...arrow} d="M32 16a11 11 0 1 0 4 8M36 24l-3-4M36 24l4-3" />}
      {motion === "break" && (
        <>
          <path d="M14 20h20" stroke="currentColor" strokeWidth="1.4" strokeDasharray="3 2" opacity="0.6" />
          <path {...arrow} d="M24 4v20M20 20l4 4 4-4" />
        </>
      )}
      {motion === "skim" && <path {...arrow} d="M6 22h12M14 18l4 4-4 4M42 22H30M34 18l-4 4 4 4" />}
      {motion === "open" && <path {...arrow} d="M14 42h-6M12 38l-4 4 4 4M24 44v3M21 45l3 3 3-3" />}
      {motion === "close" && <path {...arrow} d="M8 42h8M12 38l4 4-4 4M40 42h-8M36 38l-4 4 4 4" />}
      {motion === "remove" && (
        <>
          <HeatBase method={method} />
          <path {...arrow} d="M24 24V6M20 10l4-4 4 4" />
        </>
      )}
      {motion === "decant" && <path {...arrow} d="M30 10a12 12 0 0 1 8 14M38 24l-1-5M38 24l-5-1M36 30v4" />}
      {motion === "flip" && <path {...arrow} d="M12 20a14 14 0 0 1 24 0M36 14v6h-6M36 28a14 14 0 0 1-24 0M12 34v-6h6" />}
    </g>
  );
}
