/**
 * The logo inside the app: the bean of the app icon, drawn inline so its colours follow the colour style and day or night
 * (`--logo-tile`, `--logo-bean` in index.css). The installed icon (public/icons/) is one fixed version and does not.
 * `className` sizes and rounds it.
 */
export function Logo({ className = "" }: { className?: string }) {
  return (
    <span aria-hidden="true" data-testid="logo" className={`block overflow-hidden ${className}`}>
      <svg viewBox="0 0 512 512" className="block h-full w-full">
        <rect width="512" height="512" rx="112" fill="var(--logo-tile)" />
        <g transform="translate(256 256) rotate(-28)">
          <ellipse rx="118" ry="168" fill="var(--logo-bean)" />
          <path d="M-10 -160 C 44 -90, -44 -20, 10 40 C 56 92, -18 150, 6 166" fill="none" stroke="var(--logo-tile)" strokeWidth="22" strokeLinecap="round" />
        </g>
      </svg>
    </span>
  );
}
