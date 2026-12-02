import React from "react";

/**
 * PyBI Studio mark: two bars (the data) and a check whose long stroke continues
 * their upward trend (the verdict: a result you can trust).
 * Bars use the ink colour, the check uses the brand signal colour, so the mark
 * works on paper and on dark surfaces via CSS variables.
 */
export function LogoMark({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      role="img"
      aria-label="PyBI Studio"
      className={className}
    >
      <rect x="3" y="17" width="5.5" height="11" rx="1.5" fill="var(--brand-ink)" />
      <rect x="11" y="11" width="5.5" height="17" rx="1.5" fill="var(--brand-ink)" />
      <path
        d="M19.5 19.5 L23 23.5 L29.5 7.5"
        stroke="var(--brand-signal)"
        strokeWidth="3.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Wordmark({ tagline }: { tagline?: string }) {
  return (
    <div className="min-w-0 leading-tight">
      <div className="truncate text-[15px] font-semibold tracking-tight" style={{ color: "var(--text-main)" }}>
        PyBI <span style={{ color: "var(--brand-signal)" }}>Studio</span>
      </div>
      {tagline && (
        <div className="truncate text-[11px]" style={{ color: "var(--text-muted)" }}>
          {tagline}
        </div>
      )}
    </div>
  );
}
