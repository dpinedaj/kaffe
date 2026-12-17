/** Luci's rig: Kaffe's red husky as one layered, hand-authored SVG. Every moving part is its own group
 *  (`data-part`) with its pivot set in viewBox units, and a pose is only a transform and an opacity per part, so a
 *  change of pose is a CSS transition (luciFigure.module.css).
 *
 *  Pure TypeScript with no imports, so it can be tested in node. */

export const LUCI_POSES = [
  "front", "three", "sitting", "talk", "think", "celebrate", "worried", "sleep",
  "point-right", "point-left", "point-up", "point-down",
] as const;
/** The play scenes: a pose each, whose own short moves run from `data-pose` in luciFigure.module.css. */
export const LUCI_SCENES = ["chase", "dig", "eat", "ball", "groom", "stretch", "scratch", "ears"] as const;
export type LuciScene = (typeof LUCI_SCENES)[number];
export type LuciPose = (typeof LUCI_POSES)[number] | LuciScene;

/** The whole figure, and the head-and-bandana crop used as the avatar (legible at 32 px). */
export const VIEWBOX = "0 0 200 190";
export const AVATAR_VIEWBOX = "54 8 92 92";

const C = {
  coat: "#c8602f", coatDark: "#a54b22", cream: "#f7e7cb", creamDark: "#ead3ad", innerEar: "#f1c4ad",
  line: "#1f1611", iris: "#6cc6ee", pupil: "#101820", mouth: "#5a2418", tongue: "#ec8d9d",
  teal: "#38C6DA", blue: "#3b82f6", mist: "#cfe1f5", dirt: "#8a5a3b", dirtDark: "#5e3b26", hole: "#3a2417",
  bone: "#fbf4e6", ball: "#F2B84B", ballStripe: "#e2574c",
};
/** An outline (filled shapes) and a stroke-only line, with their width and colour. */
const line = (w = 2.4, color = C.line) => `stroke="${color}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;
const thin = (w = 1.7, color = C.line) => `${line(w, color)} fill="none"`;

type PartStyle = { t?: string; o?: number };

/** Parts hidden until a pose shows them. */
const HIDDEN = ["armR", "eyesClosed", "eyesHappy", "mouthOpen", "mouthWorried", "mouthThink", "zzz", "thought",
  "sparkles", "sweat", "hindL", "hole", "dirt", "bone", "ball"];

/** Each pose as the parts it moves; everything else rests. Rotations are clockwise in screen space. */
const POSES: Record<LuciPose, Record<string, PartStyle>> = {
  front: {},
  three: {
    head: { t: "rotate(-5deg)" }, face: { t: "translate(7px, 0)" }, mask: { t: "translate(4px, 0)" },
    earL: { t: "translate(4px, 1px) rotate(6deg)" }, earR: { t: "translate(2px, 0) scaleX(0.82)" },
    pupils: { t: "translate(1.4px, 0)" }, tail: { t: "rotate(-6deg)" },
  },
  sitting: {
    head: { t: "rotate(5deg) translateY(1px)" }, earL: { t: "rotate(-10deg)" }, earR: { t: "rotate(10deg)" },
    tail: { t: "rotate(14deg)" }, eyesOpen: { o: 0 }, eyesHappy: { o: 1 },
  },
  talk: { mouthOpen: { o: 1 }, browL: { t: "translateY(-1.5px)" }, browR: { t: "translateY(-1.5px)" } },
  think: {
    legR: { o: 0 }, armR: { t: "rotate(-122deg) scale(0.78)", o: 1 }, head: { t: "rotate(7deg)" },
    browL: { t: "translateY(-3px)" }, browR: { t: "rotate(12deg) translateY(1px)" },
    pupils: { t: "translate(1.6px, -2px)" }, mouthSmile: { o: 0 }, mouthThink: { o: 1 }, thought: { o: 1 },
  },
  celebrate: {
    eyesOpen: { o: 0 }, eyesHappy: { o: 1 }, mouthOpen: { o: 1 }, legR: { o: 0 },
    armR: { t: "rotate(-58deg)", o: 1 }, earL: { t: "rotate(-6deg)" }, earR: { t: "rotate(6deg)" }, sparkles: { o: 1 },
  },
  worried: {
    browL: { t: "rotate(-22deg) translateY(-1px)" }, browR: { t: "rotate(22deg) translateY(-1px)" },
    earL: { t: "rotate(-30deg)" }, earR: { t: "rotate(30deg)" }, mouthSmile: { o: 0 }, mouthWorried: { o: 1 },
    pupils: { t: "translate(0, 1px)" }, head: { t: "translateY(2px)" }, tail: { t: "rotate(28deg)" }, sweat: { o: 1 },
  },
  // curled up: head down on the chest, ears flat, tail along the floor
  sleep: {
    root: { t: "translateY(1px) scale(1.05, 0.93)" }, eyesOpen: { o: 0 }, eyesClosed: { o: 1 },
    head: { t: "rotate(8deg) translateY(13px)" },
    earL: { t: "rotate(-26deg)" }, earR: { t: "rotate(26deg)" }, tail: { t: "rotate(46deg)" }, zzz: { o: 1 },
    body: { t: "scaleY(0.97)" }, bandana: { t: "translateY(3px)" },
  },
  "point-right": {
    legR: { o: 0 }, armR: { t: "rotate(-12deg)", o: 1 }, head: { t: "rotate(-4deg)" },
    face: { t: "translate(3px, -1px)" }, pupils: { t: "translate(1.8px, -0.4px)" }, earL: { t: "rotate(-4deg)" },
  },
  "point-left": {},   // point-right mirrored, below
  "point-up": {
    legR: { o: 0 }, armR: { t: "translate(16px, -2px) rotate(-64deg)", o: 1 }, head: { t: "rotate(-5deg) translateY(-1px)" },
    pupils: { t: "translate(1px, -2px)" }, browL: { t: "translateY(-2px)" }, browR: { t: "translateY(-2px)" },
  },
  "point-down": {
    legR: { o: 0 }, armR: { t: "rotate(38deg)", o: 1 }, head: { t: "rotate(5deg) translateY(2px)" },
    pupils: { t: "translate(1px, 1.8px)" },
  },
  // the scenes' resting shapes; their moves are keyframes on the inner `luci-*-anim` groups
  // chase the tail: Luci looks back at it, mouth open, and spins (the root flips) twice
  chase: {
    head: { t: "rotate(-7deg)" }, face: { t: "translate(6px, 1px)" }, mask: { t: "translate(3px, 0)" },
    pupils: { t: "translate(2px, 1.4px)" }, earL: { t: "rotate(-8deg)" }, earR: { t: "rotate(8deg)" },
    mouthOpen: { o: 1 }, tail: { t: "rotate(-10deg)" },
  },
  // dig: head down, ears forward, paws take turns, dirt flies and a hole with a mound opens at the feet
  dig: {
    head: { t: "rotate(4deg) translateY(7px)" }, pupils: { t: "translate(0, 2.6px)" }, earL: { t: "rotate(9deg)" },
    earR: { t: "rotate(-9deg)" }, tail: { t: "rotate(-12deg)" }, mouthOpen: { o: 1 }, hole: { o: 1 }, dirt: { o: 1 },
  },
  // eat: a bone is tossed to the, Luci catches it, chews it down in three bites and comes up happy
  eat: {
    bone: { o: 1 }, eyesOpen: { o: 0 }, eyesHappy: { o: 1 }, earL: { t: "rotate(-7deg)" }, earR: { t: "rotate(7deg)" },
    mouthOpen: { o: 1 },
  },
  // ball: the right paw bats a ball, it rolls away and comes back
  ball: {
    ball: { o: 1 }, head: { t: "rotate(6deg)" }, pupils: { t: "translate(1.6px, 2px)" }, earL: { t: "rotate(4deg)" },
    earR: { t: "rotate(-6deg)" }, tail: { t: "rotate(-8deg)" },
  },
  // groom: Luci licks the raised paw, eyes shut
  groom: {
    legR: { o: 0 }, armR: { t: "rotate(-108deg) scale(0.8)", o: 1 }, head: { t: "rotate(9deg) translate(2px, 2px)" },
    eyesOpen: { o: 0 }, eyesClosed: { o: 1 }, mouthOpen: { o: 1 },
  },
  // stretch and yawn: ears back, eyes shut, a big open mouth
  stretch: {
    eyesOpen: { o: 0 }, eyesClosed: { o: 1 }, mouthOpen: { t: "scale(1.25, 1.55)", o: 1 }, earL: { t: "rotate(-22deg)" },
    earR: { t: "rotate(22deg)" }, head: { t: "rotate(-3deg) translateY(-2px)" }, browL: { t: "translateY(-2px)" },
    browR: { t: "translateY(-2px)" },
  },
  // scratch an ear with a hind leg, head tilted into it, blissful
  scratch: {
    hindL: { o: 1 }, head: { t: "rotate(-20deg) translate(-3px, 4px)" }, eyesOpen: { o: 0 }, eyesHappy: { o: 1 },
    mouthOpen: { o: 1 }, earL: { t: "rotate(-12deg)" }, tail: { t: "rotate(-8deg)" },
  },
  // ear play: wide eyes while the ears flop and perk on their own
  ears: { pupils: { t: "translate(0, -1.4px)" }, browL: { t: "translateY(-1.5px)" }, browR: { t: "translateY(-1.5px)" } },
};
POSES["point-left"] = { ...POSES["point-right"], root: { t: "scale(-1, 1)" } };

/** Every part's transform and opacity in a pose, the resting value included, so applying a pose also undoes the
 *  last one. */
export function poseStyle(pose: LuciPose): Record<string, { transform: string; opacity: string }> {
  return Object.fromEntries(PARTS.map((part) => [part, partStyle(pose, part)]));
}

/** Where a hidden limb waits, tucked over the body: the raised paw folded down over the right foreleg, the
 *  hind leg small at the haunch. A pose that shows one swings it out from there in an arc, and hiding it folds it back
 *  before it fades, so a limb is never seen detached or see-through outside the body. */
const TUCKED: Record<string, string> = { armR: "rotate(86deg) scale(0.92)", hindL: "rotate(15deg) scale(0.3)" };

function partStyle(pose: LuciPose, part: string) {
  const p = POSES[pose][part] ?? {};
  const opacity = p.o ?? (HIDDEN.includes(part) ? 0 : 1);
  return { transform: p.t ?? (opacity ? "none" : TUCKED[part] ?? "none"), opacity: String(opacity) };
}

const PARTS: string[] = [];

/** The rig's markup. `id` keeps gradient ids unique per instance; `pose` bakes that pose in (the still files and
 *  the first paint); `anim` adds the inner groups the CSS animates, so an animation never fights a pose. */
export function luciMarkup(id: string, pose: LuciPose = "front"): string {
  const g = (part: string, origin: string, body: string, anim?: string) => {
    const s = partStyle(pose, part);
    const base = `transform-box:view-box;transform-origin:${origin}`;
    const set = `${s.transform !== "none" ? `;transform:${s.transform}` : ""}${s.opacity !== "1" ? `;opacity:${s.opacity}` : ""}`;
    const inner = anim ? `<g class="${anim}" style="${base}">${body}</g>` : body;
    return `<g data-part="${part}" style="${base}${set}">${inner}</g>`;
  };
  const eye = (x: number) =>
    `<circle cx="${x}" cy="62" r="5.4" fill="${C.iris}" ${line(1.6)}/>`;
  const pupil = (x: number) =>
    `<circle cx="${x}" cy="62" r="3.1" fill="${C.pupil}"/><circle cx="${x - 1.7}" cy="60" r="1.35" fill="#fff"/>`;
  const spark = (x: number, y: number, k: number, fill: string) =>
    `<path transform="translate(${x} ${y}) scale(${k})" d="M0 -6 C1 -1 1 -1 6 0 C1 1 1 1 0 6 C-1 1 -1 1 -6 0 C-1 -1 -1 -1 0 -6 Z" fill="${fill}"/>`;
  // the tail's three segments share one drawing, clipped to the base, the middle and the curled tip (overlapping a
  // little so no seam opens while they bend)
  const tail = `<path d="M126 171 C150 174 172 160 171 136 C170 119 160 106 149 109 C141 112 144 124 149 132 C154 143 146 153 130 155 Z" fill="url(#${id}-tail)" ${line()}/>
<path d="M150 117 C155 120 158 126 158 132" ${thin(1.2)} opacity="0.5"/>`;
  const tailPiece = (k: string) => `<g clip-path="url(#${id}-tail-${k})">${tail}</g>`;
  const clod = (n: number, x: number, y: number, r: number) =>
    `<g class="luci-clod luci-dirt-${n}"><circle class="luci-dirt-y" cx="${x}" cy="${y}" r="${r}"/></g>`;
  const z = (x: number, y: number, s: number) => `<path d="M${x} ${y} h${s} l${-s} ${s} h${s}"/>`;

  return `<defs>
<linearGradient id="${id}-band" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${C.teal}"/><stop offset="1" stop-color="${C.blue}"/></linearGradient>
<linearGradient id="${id}-leg" x1="0" y1="0" x2="0" y2="1"><stop offset="0.46" stop-color="${C.coat}"/><stop offset="0.46" stop-color="${C.cream}"/></linearGradient>
<linearGradient id="${id}-tail" x1="1" y1="0" x2="0" y2="1"><stop offset="0.34" stop-color="${C.cream}"/><stop offset="0.34" stop-color="${C.coat}"/></linearGradient>
<clipPath id="${id}-tail-a"><path d="M100 128 H157 V192 H100 Z"/></clipPath>
<clipPath id="${id}-tail-b"><path d="M153 126 H190 V192 H153 Z"/></clipPath>
<clipPath id="${id}-tail-c"><path d="M128 90 H190 V131 H128 Z"/></clipPath>
</defs>
${g("root", "100px 176px", `
${g("tail", "130px 164px", `${tailPiece("a")}
<g class="luci-tail-mid-anim" style="transform-box:view-box;transform-origin:158px 152px">${tailPiece("b")}
<g class="luci-tail-tip-anim" style="transform-box:view-box;transform-origin:162px 128px">${tailPiece("c")}</g></g>`, "luci-tail-anim")}
${g("body", "100px 176px", `<path d="M78 94 C70 110 66 128 64 146 C56 150 52 162 56 172 C60 178 72 179 84 177 L116 177 C128 179 140 178 144 172 C148 162 144 150 136 146 C134 128 130 110 122 94 Z" fill="${C.coat}" ${line()}/>
<path d="M86 98 C84 118 87 142 91 172 L109 172 C113 142 116 118 114 98 Z" fill="${C.cream}"/>
<path d="M66 151 C72 141 82 143 84 157 M134 151 C128 141 118 143 116 157" ${thin(2, C.coatDark)}/>`, "luci-body-anim")}
${g("hindL", "64px 152px", `<g class="luci-hind-l-scratch" style="transform-box:view-box;transform-origin:64px 152px"><path d="M66 154 L45 128 L53 100" fill="none" stroke="${C.line}" stroke-width="16.8" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M66 154 L45 128 L53 100" fill="none" stroke="${C.coat}" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M47 120 L52 104" fill="none" stroke="${C.cream}" stroke-width="5" stroke-linecap="round"/>
<ellipse cx="54" cy="95" rx="7.5" ry="8.5" fill="${C.cream}" ${line()} transform="rotate(14 54 95)"/>
<path d="M50 89 L49 86 M55 88 L56 84.5 M59.5 91 L62 88.5" ${thin(1.3)}/></g>`, "luci-hind-l-anim")}
${g("hole", "100px 183px", `<path d="M127 186 C127 177 137 172 146 174 C154 176 157 182 155 186 Z" fill="${C.dirt}" ${line(1.6)}/>
<circle cx="139" cy="178" r="1.5" fill="${C.dirtDark}"/><circle cx="147" cy="180.5" r="1.2" fill="${C.dirtDark}"/>
<ellipse cx="100" cy="184.5" rx="25" ry="5.6" fill="${C.hole}" ${line(1.6)}/>
<path d="M80 183 Q100 179 120 183" ${thin(1.3, C.dirtDark)}/>`, "luci-hole-anim")}
${g("legL", "86px 118px", `<path d="M78 116 C77 134 77 152 77 168 L91 168 C91 152 92 134 92 116 Z" fill="url(#${id}-leg)"/>
<path d="M78 116 C77 134 77 152 77 168 M91 168 C91 156 91.4 144 91.8 132" ${thin(2.4)}/>
<path d="M73 177 C72 169 78 165 84 165 C90 165 96 169 95 177 Z" fill="${C.cream}" ${line()}/>
<path d="M81 171 L81 176 M88 171 L88 176" ${thin(1.3)}/>`, "luci-leg-l-anim")}
${g("legR", "114px 118px", `<path d="M122 116 C123 134 123 152 123 168 L109 168 C109 152 108 134 108 116 Z" fill="url(#${id}-leg)"/>
<path d="M122 116 C123 134 123 152 123 168 M109 168 C109 156 108.6 144 108.2 132" ${thin(2.4)}/>
<path d="M127 177 C128 169 122 165 116 165 C110 165 104 169 105 177 Z" fill="${C.cream}" ${line()}/>
<path d="M119 171 L119 176 M112 171 L112 176" ${thin(1.3)}/>`, "luci-leg-r-anim")}
${g("dirt", "100px 176px", `<g fill="${C.dirt}" stroke="${C.dirtDark}" stroke-width="0.8">
${clod(1, 96, 178, 2.6)}${clod(2, 104, 178, 2.2)}${clod(3, 99, 179, 1.8)}${clod(4, 102, 177, 2.4)}${clod(5, 100, 178, 1.6)}</g>`)}
${g("ball", "138px 171.5px", `<circle cx="138" cy="171.5" r="6" fill="${C.ball}" ${line(1.8)}/>
<path d="M132.5 169.5 C136 172 140 172 143.6 169.5" ${thin(1.4, C.ballStripe)}/>`, "luci-ball-anim")}
${g("bandana", "100px 92px", `<path d="M68 89 C84 96 116 96 132 89 L119 104 L100 124 L81 104 Z" fill="url(#${id}-band)" ${line()}/>
<path d="M126 88 L137 81 L136 91 Z M128 91 L138 96 L130 97 Z" fill="${C.blue}" ${line(1.8)}/>`)}
${g("head", "100px 94px", `
${g("earL", "80px 44px", `<path d="M64 54 C64 40 68 24 74 14 C76 11 79 11 81 14 L95 36 Z" fill="${C.coat}" ${line()}/>
<path d="M70 46 C70 36 72 27 76 20 L87 36 Z" fill="${C.innerEar}"/>`, "luci-ear-l-anim")}
${g("earR", "120px 44px", `<path d="M136 54 C136 40 132 24 126 14 C124 11 121 11 119 14 L105 36 Z" fill="${C.coat}" ${line()}/>
<path d="M130 46 C130 36 128 27 124 20 L113 36 Z" fill="${C.innerEar}"/>`, "luci-ear-r-anim")}
<path d="M100 30 C80 30 67 40 64 56 C62 62 58 66 54 72 C57 72 59 73 61 74 C61 81 64 86 70 89 C79 94 89 96 100 96 C111 96 121 94 130 89 C136 86 139 81 139 74 C141 73 143 72 146 72 C142 66 138 62 136 56 C133 40 120 30 100 30 Z" fill="${C.coat}" ${line()}/>
${g("mask", "100px 78px", `<path d="M100 59 C95 59 91 63 87 65 C80 63 72 64 66 70 C64 78 70 87 80 91 C88 94 112 94 120 91 C130 87 136 78 134 70 C128 64 120 63 113 65 C109 63 105 59 100 59 Z" fill="${C.cream}"/>
<path d="M100 34 C98.6 40 98.6 46 99.4 53 C100.6 46 101.4 40 100 34 Z" fill="${C.cream}" opacity="0.85"/>`)}
${g("face", "100px 70px", `
<circle cx="77" cy="79" r="4.2" fill="#f3a1a6" opacity="0.35"/><circle cx="123" cy="79" r="4.2" fill="#f3a1a6" opacity="0.35"/>
${g("browL", "86px 50px", `<ellipse cx="86" cy="50" rx="5.2" ry="3" fill="${C.cream}" transform="rotate(-15 86 50)"/>`)}
${g("browR", "114px 50px", `<ellipse cx="114" cy="50" rx="5.2" ry="3" fill="${C.cream}" transform="rotate(15 114 50)"/>`)}
${g("eyesOpen", "100px 62px", `${eye(87)}${eye(113)}
${g("pupils", "100px 62px", `${pupil(87)}${pupil(113)}`, "luci-pupils-look")}`, "luci-eyes-anim")}
${g("eyesClosed", "100px 62px", `<path d="M82 62 Q87 66 92 62 M108 62 Q113 66 118 62" ${thin(2.2)}/>`)}
${g("eyesHappy", "100px 62px", `<path d="M82 64 Q87 57.5 92 64 M108 64 Q113 57.5 118 64" ${thin(2.2)}/>`)}
<path d="M94 72 C94 68 106 68 106 72 C106 76 102 79 100 79 C98 79 94 76 94 72 Z" fill="${C.line}"/>
<ellipse cx="97.6" cy="70.6" rx="1.7" ry="0.85" fill="#6b5a52"/>
${g("mouthSmile", "100px 82px", `<path d="M100 79 L100 82 M90 81 C93 86 98 86 100 82 C102 86 107 86 110 81" ${thin()}/>`)}
${g("mouthOpen", "100px 82px", `<path d="M91 81 C94 92 106 92 109 81 C104 83 96 83 91 81 Z" fill="${C.mouth}" ${line(1.7)}/>
<path d="M95.5 86.5 C96 90.5 104 90.5 104.5 86.5 C102 87.5 98 87.5 95.5 86.5 Z" fill="${C.tongue}"/>`, "luci-mouth-open-anim")}
${g("mouthWorried", "100px 84px", `<path d="M100 79 L100 82 M92 86 C95 82.5 98 82.5 100 84 C102 82.5 105 82.5 108 86" ${thin()}/>`)}
${g("mouthThink", "100px 84px", `<path d="M100 79 L100 81" ${thin()}/><ellipse cx="103" cy="85" rx="2.3" ry="2.6" fill="${C.mouth}" ${line(1.4)}/>`)}
${g("bone", "100px 86px", `<g class="luci-bone-y" style="transform-box:view-box;transform-origin:100px 86px"><g class="luci-bone-chew" style="transform-box:view-box;transform-origin:100px 86px">
<path d="M86 83.6 H114 C115 80 120 79.5 121 82.6 C121.8 84.4 120.8 85.6 119.6 86 C120.8 86.4 121.8 87.6 121 89.4 C120 92.5 115 92 114 88.4 H86 C85 92 80 92.5 79 89.4 C78.2 87.6 79.2 86.4 80.4 86 C79.2 85.6 78.2 84.4 79 82.6 C80 79.5 85 80 86 83.6 Z" fill="${C.bone}" ${line(1.8)}/>
<path d="M88 85.4 H108" ${thin(1, C.creamDark)}/></g></g>`, "luci-bone-anim")}
`)}
`, "luci-head-anim")}
${g("armR", "114px 112px", `<path d="M110 104 L138 103 C141 103 142 107 142 112 C142 117 141 121 138 121 L110 120 Z" fill="${C.coat}" ${line()}/>
<path d="M128 103.4 L138 103 C141 103 142 107 142 112 C142 117 141 121 138 121 L128 120.6 Z" fill="${C.cream}"/>
<ellipse cx="144" cy="112" rx="8" ry="9" fill="${C.cream}" ${line()}/>
<path d="M147 106.5 L151 105.5 M148.5 112 L152 112 M147 117.5 L151 118.5" ${thin(1.3)}/>`, "luci-arm-r-anim")}
${g("zzz", "150px 30px", `<g fill="none" stroke="#a9bfd4" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${z(140, 38, 6)}${z(150, 24, 8)}${z(162, 8, 10)}</g>`, "luci-zzz-anim")}
${g("thought", "150px 30px", `<g fill="${C.mist}" ${line(1.4)}><circle cx="140" cy="42" r="2.2"/><circle cx="149" cy="31" r="3.2"/><circle cx="160" cy="17" r="5"/></g>`, "luci-thought-anim")}
${g("sparkles", "100px 40px", `${spark(152, 40, 1, "#8be3cf")}${spark(48, 34, 0.8, "#93c5fd")}${spark(160, 64, 0.6, "#93c5fd")}`, "luci-sparkles-anim")}
${g("sweat", "62px 40px", `<path d="M62 32 C59 38 58 41 61 42 C64 43 65 39 62 32 Z" fill="#a8dcff" stroke="#5b9fd1" stroke-width="1"/>`)}
`, "luci-root-anim")}`;
}

// the part names, read once from the markup so the list cannot drift from the drawing
for (const m of luciMarkup("x").matchAll(/data-part="([a-zA-Z]+)"/g)) PARTS.push(m[1]);

/** A standalone SVG file of one pose (or the avatar crop): the still poses for reduced motion, docs and exports. */
export function luciSvgFile(pose: LuciPose, opts: { avatar?: boolean; size?: number } = {}): string {
  const vb = opts.avatar ? AVATAR_VIEWBOX : VIEWBOX;
  const [, , w, h] = vb.split(" ").map(Number);
  const size = opts.size ?? (opts.avatar ? 64 : 200);
  const title = opts.avatar ? "Luci" : `Luci, ${pose.replace("-", " ")}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" width="${size}" height="${Math.round((size * h) / w)}" role="img" aria-label="${title}"><title>${title}</title>${luciMarkup(`luci-${pose}`, pose)}</svg>\n`;
}

/** Apply a pose to a mounted rig: the parts' CSS transitions blend from the last one. */
export function applyPose(svg: SVGSVGElement, pose: LuciPose) {
  const st = poseStyle(pose);
  for (const el of svg.querySelectorAll<SVGGElement>("[data-part]")) {
    const s = st[el.dataset.part!];
    if (!s) continue;
    el.style.transform = s.transform;
    el.style.opacity = s.opacity;
    // a tucked limb fades only once it has folded back (transform, then opacity)
    if (el.dataset.part! in TUCKED) el.style.transitionDelay = s.opacity === "0" ? "0s, 0.4s" : "";
  }
}
