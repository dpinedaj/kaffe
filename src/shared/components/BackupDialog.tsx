import { useEffect, useRef, useState } from "react";
import { Short } from "./Short";
import { Info } from "./Info";
import { createPortal } from "react-dom";
import { useI18n } from "../../i18n/LocaleContext";
import type { MessageKey } from "../../i18n/en";
import {
  applyBackup,
  MAX_BACKUP_BYTES,
  backupFileName,
  buildBackup,
  countBackup,
  parseBackup,
  readIdbSection,
  serializeBackup,
  type BackupFile,
  type RestoreMode,
} from "../lib/backup";

type DirectoryHandle = {
  getFileHandle(name: string, o: { create: boolean }): Promise<{ createWritable(): Promise<{ write(d: string): Promise<void>; close(): Promise<void> }> }>;
};
const pickDirectory = (): (() => Promise<DirectoryHandle>) | undefined =>
  (window as unknown as { showDirectoryPicker?: () => Promise<DirectoryHandle> }).showDirectoryPicker?.bind(window);

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Back up everything Kaffe keeps on this device to one JSON file, or restore from one. Offline; no upload. */
export function BackupDialog({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  const file = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<{ backup: BackupFile; ignored: number } | null>(null);
  const [restored, setRestored] = useState(false);
  const [chatsSkipped, setChatsSkipped] = useState(false);
  const canFolder = typeof window !== "undefined" && !!pickDirectory();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function fresh() {
    return { name: backupFileName(), text: serializeBackup(buildBackup(localStorage, new Date(), await readIdbSection())) };
  }

  async function saveDownload() {
    try {
      const { name, text } = await fresh();
      download(name, text);
      setError(null);
      setMessage(t("backup.saved", { name }));
    } catch {
      setMessage(null);
      setError(t("backup.saveFailed"));
    }
  }

  async function saveFolder() {
    try {
      const dir = await pickDirectory()!();
      const { name, text } = await fresh();
      const w = await (await dir.getFileHandle(name, { create: true })).createWritable();
      await w.write(text);
      await w.close();
      setError(null);
      setMessage(t("backup.saved", { name }));
    } catch (e) {
      if ((e as Error)?.name === "AbortError") return;
      setMessage(null);
      setError(t("backup.saveFailed"));
    }
  }

  async function onPick(f: File | undefined) {
    if (!f) return;
    setMessage(null);
    if (f.size > MAX_BACKUP_BYTES) {
      setPending(null);
      setError(t("backup.error.tooBig"));
      return;
    }
    let text: string;
    try {
      text = await f.text();
    } catch {
      setPending(null);
      setError(t("backup.error.notJson"));
      return;
    }
    const parsed = parseBackup(text);
    if (!parsed.ok) {
      setPending(null);
      setError(t(`backup.error.${parsed.error}` as MessageKey));
      return;
    }
    setError(null);
    setPending({ backup: parsed.backup, ignored: parsed.ignored });
  }

  async function restore(mode: RestoreMode) {
    if (!pending) return;
    if (mode === "replace" && !window.confirm(t("backup.replaceConfirm"))) return;
    let skipped = false;
    try {
      await applyBackup(localStorage, pending.backup, mode, () => (skipped = true));
    } catch {
      setError(t("backup.restoreFailed"));
      return;
    }
    setError(null);
    setPending(null);
    setChatsSkipped(skipped);
    setRestored(true);
  }

  const counts = pending ? countBackup(pending.backup) : null;
  const btn = "w-full rounded-2xl bg-card2 px-4 py-3 text-left text-[15px] font-semibold text-fg";

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t("backup.title")}
      data-kb-lift
      className="fixed inset-0 z-[60] flex items-center justify-center bg-(--scrim) px-6 backdrop-blur-sm"
      onClick={onClose}
    >
      <div data-kb-fit className="sheet-glass max-h-[90dvh] w-full max-w-sm overflow-y-auto rounded-3xl bg-card p-5 text-left shadow-2xl ring-1 ring-line" onClick={(e) => e.stopPropagation()}>
        <div className="text-[17px] font-semibold text-fg">{t("backup.title")}</div>
        <div className="mt-2 text-[13px] leading-relaxed text-label"><Short text={t("backup.intro")} title={t("backup.title")} max={72} /></div>
        <div className="mt-4 space-y-2">
          <button type="button" className={btn} onClick={() => void saveDownload()}>
            {t("backup.export")}
          </button>
          {canFolder && (
            <button type="button" className={btn} onClick={saveFolder}>
              {t("backup.exportFolder")}
            </button>
          )}
          <button type="button" className={btn} onClick={() => file.current?.click()}>
            {t("backup.import")}
          </button>
          <input
            ref={file}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              void onPick(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </div>
        {message && <p className="mt-3 text-[13px] text-green" role="status">{message}</p>}
        {error && <div className="mt-3 text-[13px] text-orange" role="alert"><Short text={error} title={t("backup.title")} /></div>}
        {pending && counts && (
          <div className="mt-4 rounded-2xl bg-card2 p-3">
            <div className="text-[14px] font-semibold text-fg">
              {t("backup.found", { date: pending.backup.exportedAt.slice(0, 10) || "?" })}
            </div>
            <div className="mt-1 text-[12px] leading-relaxed text-muted">
              {t("backup.contentsShort", { ...counts })}{" "}
              <Info title={t("backup.found", { date: pending.backup.exportedAt.slice(0, 10) || "?" })}>{t("backup.contents", { ...counts })}</Info>
            </div>
            {pending.ignored > 0 && <p className="mt-1 text-[12px] text-muted">{t("backup.ignored", { n: pending.ignored })}</p>}
            <button type="button" onClick={() => void restore("merge")} className="mt-3 w-full rounded-xl bg-accent px-3 py-2.5 text-[14px] font-semibold text-on-accent">
              {t("backup.merge")}
            </button>
            <p className="mt-1 text-[12px] text-muted">{t("backup.mergeHelp")}</p>
            <button type="button" onClick={() => void restore("replace")} className="mt-3 w-full rounded-xl px-3 py-2.5 text-[14px] font-semibold text-orange ring-1 ring-orange/50">
              {t("backup.replace")}
            </button>
            <div className="mt-1 text-[12px] text-muted"><Short text={t("backup.replaceHelp")} title={t("backup.replace")} /></div>
          </div>
        )}
        {restored && (
          <div className="mt-4">
            <p className="text-[13px] text-green" role="status">{t("backup.done")}</p>
            {chatsSkipped && <div className="mt-1 text-[12px] text-orange"><Short text={t("backup.chatsSkipped")} title={t("backup.title")} /></div>}
            <button type="button" onClick={() => window.location.reload()} className="mt-2 w-full rounded-2xl bg-accent px-4 py-3 text-[15px] font-semibold text-on-accent">
              {t("backup.reload")}
            </button>
          </div>
        )}
        <button type="button" onClick={onClose} className="mt-3 w-full rounded-2xl px-4 py-2.5 text-[15px] font-medium text-accent-ink">
          {t("backup.close")}
        </button>
      </div>
    </div>,
    document.body,
  );
}

