import { useState } from "react";
import { Short } from "./Short";
import { useI18n } from "../../i18n/LocaleContext";
import { allSkillsMarkdown, skillFileName, skillMarkdown, skillPlainText, type ExportableSkill } from "../lib/ai/skills/skillExport";
import type { CoachAreaConfig } from "../lib/ai/skills/types";

function download(filename: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/markdown;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/** "Use these skills in your own assistant": copy as custom instructions, or download as Claude skill files. */
export function SkillExport({ configs }: { configs: CoachAreaConfig[] }) {
  const { t, locale } = useI18n();
  const [copied, setCopied] = useState<string | null>(null);
  const list: ExportableSkill[] = [];
  for (const cfg of configs) {
    for (const skill of cfg.skills) {
      const found = list.find((e) => e.skill.id === skill.id);
      if (found) {
        // A skill for both areas (research) carries every area's intro.
        if (!found.base.includes(cfg.base)) found.base = `${found.base}\n${cfg.base}`;
        continue;
      }
      list.push({ skill, title: t(skill.titleKey), description: t(skill.descKey), base: cfg.base });
    }
  }

  async function copy(e: ExportableSkill) {
    try {
      await navigator.clipboard.writeText(skillPlainText(e, locale));
      setCopied(e.skill.id);
    } catch {
      setCopied("fail");
    }
  }
  const btn = "rounded-lg bg-card2 px-2.5 py-1 font-semibold text-white";

  return (
    <details className="mt-3 text-[12px]">
      <summary className="cursor-pointer text-blue underline">{t("coach.skillsExportTitle")}</summary>
      <div className="mt-2 text-muted"><Short text={t("coach.skillsExportBlurb")} title={t("coach.skillsExportTitle")} max={80} /></div>
      <ul className="mt-2 space-y-2">
        {list.map((e) => (
          <li key={e.skill.id} className="rounded-lg bg-card px-2.5 py-2">
            <div className="font-semibold text-white">{e.title}</div>
            <div className="text-muted">{e.description}</div>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <button type="button" className={btn} onClick={() => void copy(e)}>
                {t("coach.skillCopy")}
              </button>
              <button type="button" className={btn} onClick={() => download(`${skillFileName(e.skill.id)}.SKILL.md`, skillMarkdown(e, locale))}>
                {t("coach.skillDownload")}
              </button>
              {copied === e.skill.id && <span className="text-green" role="status">{t("coach.agentCopied")}</span>}
              {copied === "fail" && <span className="text-orange" role="status">{t("coach.agentCopyFail")}</span>}
            </div>
          </li>
        ))}
      </ul>
      <button type="button" className={`${btn} mt-2`} onClick={() => download("kaffe-coach-skills.md", allSkillsMarkdown(list, locale))}>
        {t("coach.skillDownloadAll")}
      </button>
    </details>
  );
}
