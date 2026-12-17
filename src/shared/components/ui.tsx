import { useId, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`obsidian rounded-3xl ${className}`}>{children}</div>;
}

export function Row({
  label,
  children,
  last = false,
  inline = false,
  hint,
  dense = false,
  stacked = false,
}: {
  label: string;
  children: ReactNode;
  last?: boolean;
  /** An (i) or icon that sits right after the label, outside the clipped value box. */
  hint?: ReactNode;
  /** Tighter rows, for the dashboard cards. */
  dense?: boolean;
  /** Label above the control at every width (a wide control in a narrow column). */
  stacked?: boolean;
  /** Keep label and value on one line on phones too — for short values. */
  inline?: boolean;
}) {
  const border = last ? "" : "border-b border-line";
  const py = dense ? "py-2" : "py-3";
  const labelId = useId();
  const box = useRef<HTMLDivElement>(null);
  // The row's label names its control: a row with one input, select or switch and no name of its own gets
  // aria-labelledby pointing at the label (rows with several buttons carry their own text).
  useLayoutEffect(() => {
    const controls = box.current?.querySelectorAll("input, select, textarea, [role=switch]");
    if (controls?.length !== 1) return;
    const c = controls[0];
    if (!c.hasAttribute("aria-label") && !c.hasAttribute("aria-labelledby")) c.setAttribute("aria-labelledby", labelId);
  });
  if (inline) {
    return (
      // Label and value share the line when the label's longest word, the gap and the value fit; otherwise the value
      // drops under it, right-aligned and full width. Nothing overlaps and switches or steppers are never clipped; only a
      // value wider than the whole row truncates. Selects size to their chosen option (Select: field-sizing).
      <div className={`flex flex-wrap items-center gap-x-3 gap-y-1 px-4 ${py} ${border}`}>
        {hint ? (
          <span className="flex grow basis-0 items-center gap-1.5">
            <span id={labelId} className="text-[15px] leading-snug text-fg">{label}</span>
            <span className="shrink-0">{hint}</span>
          </span>
        ) : (
          <span id={labelId} className="grow basis-0 text-[15px] leading-snug text-fg">{label}</span>
        )}
        <div ref={box} className="ml-auto min-w-0 max-w-full truncate text-right [&>*]:text-right">{children}</div>
      </div>
    );
  }
  return (
    <div
      className={`flex flex-col items-stretch gap-1.5 px-4 ${py} ${stacked ? "" : "sm:flex-row sm:items-center sm:justify-between sm:gap-4"} ${border}`}
    >
      <span id={labelId} className={`text-[13px] text-muted ${stacked ? "" : "sm:text-[15px] sm:text-fg"}`}>{label}</span>
      <div ref={box} className={`flex min-w-0 justify-end ${stacked ? "" : "sm:block sm:text-right"}`}>{children}</div>
    </div>
  );
}

export function Select({
  value,
  onChange,
  children,
}: {
  value: string;
  onChange: (v: string) => void;
  children: ReactNode;
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="w-full max-w-none appearance-none bg-transparent [field-sizing:content] text-left text-[15px] font-medium text-accent-ink outline-none sm:max-w-[220px] sm:text-right"
    >
      {children}
    </select>
  );
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; /** Name, when it is not in a Row. */ label?: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={`relative h-[31px] w-[51px] shrink-0 rounded-full transition-colors ${on ? "bg-accent" : "bg-muted/40"}`}
    >
      <span
        className={`absolute top-[2px] left-[2px] h-[27px] w-[27px] rounded-full bg-white transition-transform ${
          on ? "translate-x-5" : ""
        }`}
      />
    </button>
  );
}

export function Pill({
  children,
  tone = "muted",
}: {
  children: ReactNode;
  tone?: "muted" | "green" | "orange" | "blue";
}) {
  const map = {
    muted: "text-label",
    green: "text-green",
    orange: "text-orange",
    blue: "text-blue",
  };
  return <span className={`text-[12px] font-medium ${map[tone]}`}>{children}</span>;
}

export function DraftNumber({
  value,
  onChange,
  onEmpty,
  disabled,
  step,
  className = "",
}: {
  value: number;
  onChange: (n: number) => void;
  onEmpty?: () => void;
  disabled?: boolean;
  step?: number;
  className?: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      type="number"
      inputMode="decimal"
      step={step ?? "any"}
      disabled={disabled}
      value={draft ?? String(value)}
      onChange={(e) => {
        const raw = e.target.value.replace(",", ".");
        if (raw !== "" && !/^-?\d*\.?\d*$/.test(raw)) return;
        setDraft(raw);
        if (raw === "" || raw === "-" || raw === ".") return;
        const n = Number(raw);
        if (Number.isFinite(n)) onChange(n);
      }}
      onBlur={() => {
        if (draft === "" || draft === "-" || draft === ".") onEmpty?.();
        setDraft(null);
      }}
      className={className}
    />
  );
}

export function Field({
  label,
  value,
  className = "",
  title,
  compact = false,
}: {
  label: string;
  value: string;
  className?: string;
  title?: string;
  /** Label and value side by side on phones too (shorter rows). */
  compact?: boolean;
}) {
  return (
    <div
      title={title}
      className={`flex min-w-0 px-4 ${
        compact
          ? "items-baseline justify-between gap-3 py-2"
          : "flex-col items-start gap-0.5 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
      } ${className}`}
    >
      <span className={`shrink-0 text-[13px] text-muted ${compact ? "" : "sm:text-[15px] sm:text-label"}`}>{label}</span>
      <span
        className={`min-w-0 text-[15px] font-medium leading-snug break-words text-fg ${
          compact ? "flex-1 text-right" : "w-full sm:flex-1 sm:text-right"
        }`}
      >
        {value}
      </span>
    </div>
  );
}

const BUTTON_VARIANT = {
  primary: "bg-accent font-semibold text-on-accent",
  secondary: "bg-card2 font-medium text-accent-ink",
  ghost: "font-medium text-accent-ink",
} as const;
const BUTTON_SIZE = {
  sm: "rounded-xl px-4 py-2 text-[13px]",
  md: "min-h-11 rounded-xl px-5 py-3 text-[15px]",
} as const;

/** Shared button: primary (filled blue), secondary (grey card), ghost (text only). `md` keeps a 44px touch target. */
export function Button({
  variant = "primary",
  size = "md",
  type = "button",
  className = "",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: keyof typeof BUTTON_VARIANT;
  size?: keyof typeof BUTTON_SIZE;
}) {
  return (
    <button
      type={type}
      className={`${BUTTON_VARIANT[variant]} ${BUTTON_SIZE[size]} disabled:opacity-50 ${className}`}
      {...rest}
    />
  );
}

/** One segmented-control style (Rest/RTD, density entry, view switches). */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  className = "",
  size = "md",
}: {
  options: readonly (readonly [id: T, label: string])[];
  value: T;
  onChange: (id: T) => void;
  className?: string;
  size?: "sm" | "md";
}) {
  return (
    // A full-width switch can pass `@container` in className: under 11rem its labels shrink a step to stay inside the
    // pill. Not a container by default: a container has no natural width, so a content-sized switch would collapse.
    <div role="group" className={`flex rounded-lg bg-card2 p-0.5 ${className}`}>
      {options.map(([id, label]) => (
        <button
          key={id}
          type="button"
          aria-pressed={value === id}
          onClick={() => onChange(id)}
          className={`flex-1 whitespace-nowrap rounded-md font-semibold ${size === "sm" ? "px-2.5 py-1 text-[12px]" : "px-2.5 py-1.5 text-[12px]"} sm:flex-none @max-[11rem]:text-[11px] ${
            value === id ? "bg-accent text-on-accent" : "text-muted"
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
