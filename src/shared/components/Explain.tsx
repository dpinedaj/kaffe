import type { ReactNode } from "react";
import { useLearningMode } from "../hooks/useLearningMode";
import { Info } from "./Info";

/**
 * An explanation that sits behind an (i) next to its heading, or inline in Learning mode.
 * Put it in a `flex flex-wrap` heading row: the inline text takes the full next line.
 */
export function Explain({ title, children, align }: { title: string; children: ReactNode; align?: "start" | "end" }) {
  const [learning] = useLearningMode();
  if (learning) return <div className="order-last mt-1 basis-full text-[12px] leading-relaxed text-muted">{children}</div>;
  return <Info title={title} align={align}>{children}</Info>;
}
