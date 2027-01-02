import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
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
  shareFileName,
  type BackupCounts,
  type BackupFile,
  type BackupIdb,
  type RestoreMode,
  type RestoreReport,
} from "../lib/backup";
import { seeOtherTabs } from "../hooks/useOtherTabs";
import { trapFocus } from "../lib/modalFocus";
import { MAX_ROAST_RECORDS } from "../lib/storage";

type DirectoryHandle = {
  getFileHandle(name: string, o: { create: boolean }): Promise<{ createWritable(): Promise<{ write(d: string): Promise<void>; close(): Promise<void> }> }>;
};
const pickDirectory = (): (() => Promise<DirectoryHandle>) | undefined =>
  (window as unknown as { showDirectoryPicker?: () => Promise<DirectoryHandle> }).showDirectoryPicker?.bind(window);

const shareFile = (name: string, text: string) => new File([text], name, { type: "text/plain" });

/** Can this browser hand our file to its share menu? */
function canShareBackup(): boolean {
  try {
    return typeof navigator.share === "function" && !!navigator.canShare?.({ files: [shareFile(shareFileName(), "{}")] });
  } catch {
    return false;
  }
}

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** The order of the counts in every list. */
const COUNT_ORDER: (keyof BackupCounts)[] = ["coffees", "journal", "recipes", "tasteLog", "library", "roasts", "green", "cupping", "chats"];

type View =
  | { at: "home"; share?: "closed" | "failed"; saved?: string; chatsUnread?: boolean; error?: string }
  | { at: "sent" | "downloaded"; name: string; chatsUnread: boolean }
  | { at: "file"; backup: BackupFile; ignored: number }
  | { at: "merged"; report: RestoreReport; chatsSkipped: boolean }
  | { at: "replaced"; chatsSkipped: boolean }
  | { at: "error"; text: string };

const second = "w-full rounded-2xl bg-card2 px-4 py-3 text-left text-[15px] font-semibold text-fg";
const primary = "w-full rounded-2xl bg-accent px-4 py-3 text-center text-[15px] font-semibold text-on-accent";
const caps = "text-[11px] font-semibold tracking-wide text-muted uppercase";
const panel = "mt-3 rounded-2xl bg-card2 p-3";

function Heading({ text, ok = false }: { text: string; ok?: boolean }) {
  return (
    <div className="text-[15px] font-semibold text-fg" role="status">
      {ok && <span aria-hidden="true" className="mr-1.5 text-green">✓</span>}
      {text}
    </div>
  );
}

/** Counts of one kind of thing each; zeros are not listed. */
function Counts({ title, counts }: { title: string; counts: BackupCounts }) {
  const { t } = useI18n();
  const shown = COUNT_ORDER.filter((k) => counts[k] > 0);
  if (!shown.length) return null;
  return (
    <>
      <div className={`${caps} mt-3`}>{title}</div>
      <ul className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-1" aria-label={title}>
        {shown.map((k) => (
          <li key={k} className="flex items-baseline gap-1.5 text-[12px] leading-tight text-label">
            <span className="min-w-6 text-right text-[17px] font-semibold text-fg tabular-nums">{counts[k]}</span>
            {t(`backup.count.${k}.${counts[k] === 1 ? "one" : "many"}` as MessageKey)}
          </li>
        ))}
      </ul>
    </>
  );
}

/**
 * Back up everything Kaffe keeps on this device to one file, send it to another device by hand, or merge or restore
 * such a file. No upload and no sync: the file goes only where the person sends it.
 */
export function BackupDialog({ onClose, returnFocus }: {
  onClose: () => void;
  /** Gets focus on closing: what opened the dialog is gone by then. */
  returnFocus?: RefObject<HTMLElement | null>;
}) {
  const { t, locale } = useI18n();
  const file = useRef<HTMLInputElement>(null);
  const [view, setView] = useState<View>({ at: "home" });
  const [canShare] = useState(canShareBackup);

  // "writing" from the moment a merge or replace starts, "written" once it is in.
  const restored = useRef<"writing" | "written">(undefined);

  // After a merge or replace the merged data is already written, but the app
  // holds its lists in memory and only re-reads storage on load. Reload so
  // nothing merged is overwritten by the old in-memory lists, however the
  // person leaves (Close, Escape, tap outside). Storage is written before the
  // Coach chats are, so while that runs there is no way out; it ends in a reload.
  const handleClose = () => {
    if (restored.current === "writing") return;
    if (restored.current === "written") {
      window.location.reload();
      return;
    }
    onClose();
  };
  const canFolder = typeof window !== "undefined" && !!pickDirectory();
  const sharing = useRef(false);

  // Read the Coach chats on opening: the share menu must open right on the tap, and Safari refuses a late one.
  const chats = useRef<{ idb?: BackupIdb } | null>(null);
  const [chatsUnread, setChatsUnread] = useState(false);
  useEffect(() => {
    void readIdbSection().then((idb) => {
      chats.current = { idb };
      setChatsUnread(!!idb?.unreadable);
    });
  }, []);
  const readChats = async () => (chats.current ? chats.current.idb : await readIdbSection());

  const panelRef = useRef<HTMLDivElement>(null);
  useEffect(() => trapFocus(panelRef.current, { returnTo: returnFocus?.current }), [returnFocus]);
  // A new view can remove the button that had focus.
  useEffect(() => {
    const p = panelRef.current;
    if (p && !p.contains(document.activeElement)) p.focus({ preventScroll: true });
  }, [view]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && handleClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, view]);

  const text = (idb: BackupIdb | undefined) => serializeBackup(buildBackup(localStorage, new Date(), idb));
  const fresh = async () => {
    const idb = await readChats();
    return { name: backupFileName(), text: text(idb), chatsUnread: !!idb?.unreadable };
  };
  const saveFailed = () => setView({ at: "home", error: t("backup.saveFailed") });

  async function send() {
    if (sharing.current) return;
    sharing.current = true;
    try {
      const idb = await readChats();
      const name = shareFileName();
      await navigator.share({ files: [shareFile(name, text(idb))] });
      setView({ at: "sent", name, chatsUnread: !!idb?.unreadable });
    } catch (e) {
      // AbortError: the person closed the share menu.
      setView({ at: "home", share: (e as Error)?.name === "AbortError" ? "closed" : "failed" });
    } finally {
      sharing.current = false;
    }
  }

  async function saveDownload() {
    try {
      const out = await fresh();
      download(out.name, out.text);
      setView({ at: "downloaded", name: out.name, chatsUnread: out.chatsUnread });
    } catch {
      saveFailed();
    }
  }

  async function saveFolder() {
    try {
      const dir = await pickDirectory()!();
      const out = await fresh();
      const w = await (await dir.getFileHandle(out.name, { create: true })).createWritable();
      await w.write(out.text);
      await w.close();
      setView({ at: "home", saved: out.name, chatsUnread: out.chatsUnread });
    } catch (e) {
      if ((e as Error)?.name === "AbortError") return;
      saveFailed();
    }
  }

  async function onPick(f: File | undefined) {
    if (!f) return;
    const fail = (key: MessageKey) => setView({ at: "error", text: t(key) });
    if (f.size > MAX_BACKUP_BYTES) return fail("backup.error.tooBig");
    let content: string;
    try {
      content = await f.text();
    } catch {
      return fail("backup.error.damaged");
    }
    const parsed = parseBackup(content);
    if (!parsed.ok) {
      const damaged = parsed.error === "notJson" || parsed.error === "notBackup";
      return fail(damaged ? "backup.error.damaged" : (`backup.error.${parsed.error}` as MessageKey));
    }
    setView({ at: "file", backup: parsed.backup, ignored: parsed.ignored });
  }

  async function restore(backup: BackupFile, mode: RestoreMode) {
    if (mode === "replace" && !window.confirm(t(backup.chatsMissing ? "backup.replaceConfirmNoChats" : "backup.replaceConfirm"))) return;
    if (restored.current === "writing") return;
    restored.current = "writing";
    let chatsSkipped = false;
    try {
      // The undo copy must hold what other tabs saved while the question was on screen.
      if (mode === "replace") await seeOtherTabs();
      const report = await applyBackup(localStorage, backup, mode, () => (chatsSkipped = true));
      restored.current = "written";
      setView(mode === "merge" ? { at: "merged", report, chatsSkipped } : { at: "replaced", chatsSkipped });
    } catch {
      // Rolled back: nothing changed, so leaving needs no reload.
      restored.current = undefined;
      setView({ at: "error", text: t(mode === "merge" ? "backup.mergeFailed" : "backup.restoreFailed") });
    }
  }

  function fileDate(iso: string): string {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "?";
    return new Intl.DateTimeFormat(locale === "es" ? "es" : "en-GB", { day: "numeric", month: "short", year: "numeric" }).format(d);
  }

  const skippedChats = (skipped: boolean): ReactNode =>
    skipped && <div className="mt-2 text-[12px] text-orange"><Short text={t("backup.chatsSkipped")} title={t("backup.title")} /></div>;

  const note = (key: MessageKey) => <p className="mt-2 text-[12px] leading-snug text-orange" role="status">{t(key)}</p>;

  function result(report: RestoreReport, chatsSkipped: boolean) {
    const kept = COUNT_ORDER.reduce((n, k) => n + report.keptUndated[k], 0);
    const upToDate = !report.changed && !chatsSkipped;
    const notes = (
      <>
        {kept > 0 && <p className="mt-3 text-[12px] leading-snug text-muted">{t(kept === 1 ? "backup.keptOne" : "backup.keptMany", { n: kept })}</p>}
        {report.trimmedPlans.map((name, i) => (
          <p key={i} className="mt-2 text-[12px] leading-snug text-orange">{t("backup.trimmed", { name, max: MAX_ROAST_RECORDS })}</p>
        ))}
        {report.trimmedLists.map((item, i) => (
          <p key={i} className="mt-2 text-[12px] leading-snug text-orange">{t(item.note, { max: item.max })}</p>
        ))}
      </>
    );
    if (upToDate) {
      return (
        <div className={panel}>
          <Heading text={t("backup.upToDate")} ok />
          <p className="mt-1 text-[13px] text-label">{t("backup.upToDateBody")}</p>
          {notes}
        </div>
      );
    }
    return (
      <>
        <div className={panel}>
          <Heading text={t("backup.merged")} ok />
          <Counts title={t("backup.added")} counts={report.added} />
          <Counts title={t("backup.updated")} counts={report.updated} />
          {notes}
          {skippedChats(chatsSkipped)}
        </div>
        <button type="button" onClick={() => window.location.reload()} className={`${primary} mt-3`}>
          {t("backup.reloadToSee")}
        </button>
        <p className="mt-1.5 text-[12px] leading-snug text-muted">{t("backup.reloadThenSend")}</p>
      </>
    );
  }

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t("backup.title")}
      data-kb-lift
      className="fixed inset-0 z-[60] flex items-center justify-center bg-(--scrim) px-6 backdrop-blur-sm"
      onClick={handleClose}
    >
      <div ref={panelRef} tabIndex={-1} data-kb-fit className="sheet-glass max-h-[90dvh] w-full max-w-sm overflow-y-auto rounded-3xl bg-card p-5 text-left shadow-2xl ring-1 ring-line outline-none" onClick={(e) => e.stopPropagation()}>
        <div className="text-[17px] font-semibold text-fg">{t("backup.title")}</div>

        {view.at === "home" && (
          <>
            <div className="mt-2 text-[13px] leading-relaxed text-label">
              {t("backup.intro")}{" "}
              <Info title={t("backup.about")} trap>
                <p>{t("backup.aboutBody")}</p>
                <p className="mt-2">{t("backup.aboutSync")}</p>
              </Info>
            </div>
            {chatsUnread && !(view.saved && view.chatsUnread) && note("backup.chatsUnread")}
            <div className="mt-4 space-y-2">
              <button type="button" className={primary} aria-label={t(canShare ? "backup.send" : "backup.downloadToSend")} onClick={() => void (canShare ? send() : saveDownload())}>
                {t(canShare ? "backup.send" : "backup.downloadToSend")}
                <span className="mt-0.5 block text-[12px] font-medium">{t(canShare ? "backup.sendHelp" : "backup.downloadToSendHelp")}</span>
              </button>
              {view.share === "closed" && <p className="text-[13px] text-muted" role="status">{t("backup.shareClosed")}</p>}
              {view.share === "failed" && (
                <div role="alert" className="rounded-2xl bg-card2 p-3">
                  <p className="text-[13px] text-orange">{t("backup.shareFailed")}</p>
                  <button type="button" className="mt-2 w-full rounded-xl px-3 py-2.5 text-[14px] font-semibold text-accent-ink ring-1 ring-line" onClick={() => void saveDownload()}>
                    {t("backup.downloadInstead")}
                  </button>
                </div>
              )}
              {canShare && view.share !== "failed" && (
                <button type="button" className={second} onClick={() => void saveDownload()}>
                  {t("backup.export")}
                </button>
              )}
              {canFolder && (
                <button type="button" className={second} onClick={() => void saveFolder()}>
                  {t("backup.exportFolder")}
                </button>
              )}
              <button type="button" className={second} onClick={() => file.current?.click()}>
                {t("backup.import")}
              </button>
            </div>
            {view.saved && <p className="mt-3 text-[13px] text-green" role="status">{t("backup.saved", { name: view.saved })}</p>}
            {view.saved && view.chatsUnread && note("backup.chatsUnread")}
            {view.error && <p className="mt-3 text-[13px] text-orange" role="alert">{view.error}</p>}
          </>
        )}

        {(view.at === "sent" || view.at === "downloaded") && (
          <div className={panel}>
            <Heading text={t(view.at === "sent" ? "backup.sentTitle" : "backup.downloadedTitle")} ok />
            <p className="mt-0.5 text-[12px] break-all text-muted">{view.name}</p>
            {view.chatsUnread && note("backup.chatsUnread")}
            <div className={`${caps} mt-3`}>{t("backup.otherDevice")}</div>
            <ol className="mt-1 list-decimal space-y-1 pl-4 text-[13px] leading-snug text-label">
              <li>{t(view.at === "sent" ? "backup.stepSaveSent" : "backup.stepSaveDownloaded")}</li>
              <li>{t("backup.stepOpen")}</li>
              <li>{t("backup.stepMerge")}</li>
            </ol>
            <p className="mt-2 text-[13px] leading-snug text-label">{t("backup.sendBack")}</p>
            <p className="mt-2 text-[12px] leading-snug text-muted">{t("backup.noDelete")}</p>
          </div>
        )}

        {view.at === "file" && (
          <>
            <div className={panel}>
              <Heading text={t("backup.found", { date: fileDate(view.backup.exportedAt) })} />
              <Counts title={t("backup.inFile")} counts={countBackup(view.backup)} />
              {view.ignored > 0 && <p className="mt-2 text-[12px] text-muted">{t("backup.ignored", { n: view.ignored })}</p>}
              {view.backup.chatsMissing && note("backup.chatsMissing")}
            </div>
            <button type="button" onClick={() => void restore(view.backup, "merge")} className={`${primary} mt-3`}>
              {t("backup.merge")}
            </button>
            <p className="mt-1.5 text-[12px] leading-snug text-muted">{t("backup.mergeHelp")} {t("backup.noDelete")}</p>
            <div className="mt-3 border-t border-line pt-3">
              <button type="button" onClick={() => void restore(view.backup, "replace")} className="w-full rounded-2xl px-4 py-2.5 text-[14px] font-semibold text-red ring-1 ring-red">
                {t("backup.replace")}
              </button>
              <p className="mt-1.5 text-[12px] leading-snug text-red">{t("backup.replaceHelp")}</p>
            </div>
          </>
        )}

        {view.at === "merged" && result(view.report, view.chatsSkipped)}

        {view.at === "replaced" && (
          <div className="mt-4">
            <p className="text-[13px] text-green" role="status">{t("backup.done")}</p>
            {skippedChats(view.chatsSkipped)}
            <button type="button" onClick={() => window.location.reload()} className={`${primary} mt-2`}>
              {t("backup.reload")}
            </button>
          </div>
        )}

        {view.at === "error" && (
          <>
            <p className="mt-3 text-[13px] leading-snug text-orange" role="alert">{view.text}</p>
            <button type="button" className={`${second} mt-3 text-center`} onClick={() => file.current?.click()}>
              {t("backup.chooseAnother")}
            </button>
          </>
        )}

        <input
          ref={file}
          type="file"
          accept="application/json,.json,text/plain,.txt"
          className="hidden"
          onChange={(e) => {
            void onPick(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <button type="button" onClick={handleClose} className="mt-3 w-full rounded-2xl px-4 py-2.5 text-[15px] font-medium text-accent-ink">
          {t("backup.close")}
        </button>
      </div>
    </div>,
    document.body,
  );
}
