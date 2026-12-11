import { useEffect, useRef, useState } from "react";
import { useI18n } from "../../i18n/LocaleContext";
import type { CoachAttachment } from "../lib/ai/chatStore";
import { uploadProblem } from "../lib/ai/upload";

/** One thing the user can attach. The shell builds these (it knows the screens); this menu only lists them. */
export interface AttachItem {
  key: string;
  label: string;
  disabled?: boolean;
  /** Builds the snapshot when picked. */
  build?: () => CoachAttachment;
  /** A pick list instead (e.g. a roast from the Library). */
  options?: { value: string; label: string; build: () => CoachAttachment }[];
  /** A file picker instead: the shell's parser reads the text (it throws when the file is not what it says). */
  upload?: { exts: string[]; read: (name: string, text: string) => CoachAttachment };
}

export function AttachMenu({ items, onAttach }: { items: AttachItem[]; onAttach: (a: CoachAttachment) => void }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [picking, setPicking] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState<AttachItem | null>(null);
  const box = useRef<HTMLDivElement>(null);
  // Like the other menus: a tap anywhere else or Escape closes it (Escape stops here, so the coach behind stays open).
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      setOpen(false);
    };
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [open]);
  const done = (a: CoachAttachment) => {
    setOpen(false);
    setPicking(null);
    setError(null);
    onAttach(a);
  };
  async function readFile(f: File | undefined) {
    const up = uploading?.upload;
    if (!f || !up) return;
    const problem = uploadProblem(f, up.exts);
    if (problem) return setError(t(problem));
    try {
      done(up.read(f.name, await f.text()));
    } catch {
      setError(t("coach.upload.unreadable"));
    }
  }
  return (
    <div ref={box} className="relative">
      <button
        type="button"
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[20px] leading-none text-label hover:text-white"
        aria-expanded={open}
        aria-label={t("coach.attach")}
        title={t("coach.attach")}
        onClick={() => setOpen(!open)}
      >
        +
      </button>
      <input
        ref={file}
        type="file"
        className="hidden"
        accept={uploading?.upload?.exts.join(",")}
        onChange={(e) => {
          void readFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      {open && (
        <div className="absolute bottom-full left-0 z-10 mb-1 w-64 max-w-[calc(100vw-2rem)] space-y-1 rounded-xl bg-card p-2 text-[13px] shadow-2xl ring-1 ring-line">
          {items.map((it) => (
            <div key={it.key}>
              <button
                type="button"
                disabled={it.disabled}
                onClick={() => {
                  if (it.upload) {
                    setUploading(it);
                    setError(null);
                    // The accept list follows the picked item, so open the dialog after it renders.
                    setTimeout(() => file.current?.click(), 0);
                  } else if (it.options) setPicking(picking === it.key ? null : it.key);
                  else if (it.build) done(it.build());
                }}
                className="block w-full rounded-lg px-2 py-2 text-left text-white hover:bg-card2 disabled:text-muted disabled:hover:bg-transparent"
              >
                {it.label}
              </button>
              {picking === it.key && it.options && (
                <select
                  aria-label={it.label}
                  defaultValue=""
                  className="mt-1 w-full rounded-lg bg-card2 px-2 py-2 text-[13px] text-white"
                  onChange={(e) => {
                    const o = it.options!.find((x) => x.value === e.target.value);
                    if (o) done(o.build());
                  }}
                >
                  <option value="" disabled>
                    {t("coach.attach.pick")}
                  </option>
                  {it.options.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              )}
            </div>
          ))}
          {error && <p className="px-2 py-1 text-[12px] text-orange" role="alert">{error}</p>}
        </div>
      )}
    </div>
  );
}
