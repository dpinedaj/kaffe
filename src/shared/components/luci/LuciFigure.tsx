import { useId, useLayoutEffect, useRef, useState } from "react";
import { applyPose, AVATAR_VIEWBOX, type LuciPose, luciMarkup, VIEWBOX } from "./luciRig";
import s from "./luciFigure.module.css";

/**
 * Luci drawn from the rig. The markup is built once; a new pose only rewrites each part's transform and opacity, so
 * CSS transitions blend one pose into the next. The pose's own short moves (talk, a celebration, the zzz) run from
 * `data-pose` in luciFigure.module.css; reduced motion gets the still pose. `avatar` crops to the head and bandana.
 */
export function LuciFigure({ pose, avatar, className }: { pose: LuciPose; avatar?: boolean; className?: string }) {
  const id = `luci${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const ref = useRef<SVGSVGElement>(null);
  // the first pose is baked into the markup, so nothing transitions on mount
  const [markup] = useState(() => luciMarkup(id, pose));
  useLayoutEffect(() => {
    if (ref.current) applyPose(ref.current, pose);
  }, [pose]);
  return (
    <svg
      ref={ref}
      viewBox={avatar ? AVATAR_VIEWBOX : VIEWBOX}
      className={`${s.figure}${className ? ` ${className}` : ""}`}
      data-pose={pose}
      // the avatar is a crop: props and the tail stay outside it
      style={avatar ? { overflow: "hidden" } : undefined}
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: markup }}
    />
  );
}
