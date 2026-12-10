import type { ReactNode } from "react";

/**
 * Okten's gauge mark, drawn for the app: a teal ring open at the lower left with the needle
 * leaving through the gap. The needle takes the text colour, so it reads on indigo and on white.
 */
export function GaugeMark({ size = 32 }: { size?: number }) {
  return (
    <svg
      className="mark"
      width={size}
      height={size}
      viewBox="0 0 48 48"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M10.4 38.6A18 18 0 1 1 39 37.4"
        fill="none"
        stroke="var(--teal)"
        strokeWidth="7"
        strokeLinecap="round"
      />
      <path d="M8.5 37.5 30.5 18.5" stroke="currentColor" strokeWidth="7" />
    </svg>
  );
}

/** The mark beside the bilingual name, as on the forecourt canopy. */
export function Wordmark({ sub }: { sub?: ReactNode }) {
  return (
    <div className="wordmark">
      <GaugeMark size={36} />
      <div>
        <b lang="en">OKTEN</b>
        <span lang="ar">اوكتين</span>
        {sub && <small>{sub}</small>}
      </div>
    </div>
  );
}

const PATHS: Record<string, ReactNode> = {
  station: (
    <>
      <path d="M4 20V6a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v14" />
      <path d="M3 20h12M6 9h6" />
      <path d="M14 11h2a2 2 0 0 1 2 2v3a1.5 1.5 0 0 0 3 0V8l-3-3" />
    </>
  ),
  shift: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  archive: (
    <>
      <rect x="3.5" y="4" width="17" height="4.5" rx="1" />
      <path d="M5 8.5V19a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8.5M10 12.5h4" />
    </>
  ),
  chart: (
    <>
      <path d="M4 20h16" />
      <path d="M7 16v-4M12 16V7M17 16v-6" />
    </>
  ),
  route: (
    <>
      <circle cx="6" cy="18" r="2.2" />
      <circle cx="18" cy="6" r="2.2" />
      <path d="M8.2 18H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h6.8" />
    </>
  ),
  gauge: (
    <>
      <path d="M5.6 18.4A9 9 0 1 1 18.4 18.4" />
      <path d="M12 13.5 16 9" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8" />
    </>
  ),
  truck: (
    <>
      <path d="M3 6.5h11v10H3zM14 10h3.5l3 3v3.5H14" />
      <circle cx="7" cy="17.5" r="1.8" />
      <circle cx="17" cy="17.5" r="1.8" />
    </>
  ),
  people: (
    <>
      <circle cx="9" cy="8" r="3.2" />
      <path d="M3.5 19a5.5 5.5 0 0 1 11 0" />
      <path d="M15.5 5.2a3 3 0 0 1 0 5.6M17 14a5 5 0 0 1 3.5 5" />
    </>
  ),
  bell: (
    <>
      <path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" />
      <path d="M10 20.5a2 2 0 0 0 4 0" />
    </>
  ),
  camera: (
    <>
      <path d="M4 8h3l1.5-2.5h7L17 8h3v11H4z" />
      <circle cx="12" cy="13" r="3.5" />
    </>
  ),
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  user: (
    <>
      <circle cx="12" cy="8.5" r="3.5" />
      <path d="M5 20a7 7 0 0 1 14 0" />
    </>
  ),
  out: (
    <>
      <path d="M14 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4" />
      <path d="M10 8l-4 4 4 4M6 12h9" />
    </>
  ),
  signal: (
    <>
      <path d="M4 18h.01M8 18v-3M12 18v-6M16 18V9M20 18V6" />
    </>
  ),
};

/** One stroke icon set for the whole app, 24px grid, 1.8 stroke. */
export function Icon({ name, size = 22 }: { name: keyof typeof PATHS | string; size?: number }) {
  return (
    <svg
      className="ic"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {PATHS[name]}
    </svg>
  );
}

/**
 * A tank's level as the brand gauge: a 270° ring that fills with stock and a needle at the level.
 * Low stock turns the ring amber, near empty red; the number below always says it in words too.
 */
export function TankGauge({ share }: { share: number }) {
  const clamped = Math.max(0, Math.min(100, share));
  const sweep = 270;
  const r = 40;
  const arc = (2 * Math.PI * r * sweep) / 360;
  const tone = clamped < 10 ? "bad" : clamped < 25 ? "warn" : "ok";
  // 0% points to the lower left (225° in screen terms), 100% to the lower right.
  const angle = ((135 + (sweep * clamped) / 100) * Math.PI) / 180;
  const nx = 50 + Math.cos(angle) * 27;
  const ny = 50 + Math.sin(angle) * 27;
  return (
    <svg className={`tgauge ${tone}`} viewBox="0 0 100 92" aria-hidden="true" focusable="false">
      <circle
        className="track"
        cx="50"
        cy="50"
        r={r}
        pathLength={arc}
        strokeDasharray={`${arc} 999`}
        transform="rotate(135 50 50)"
      />
      <circle
        className="fill"
        cx="50"
        cy="50"
        r={r}
        strokeDasharray={`${(arc * clamped) / 100} 999`}
        transform="rotate(135 50 50)"
      />
      <line className="needle" x1="50" y1="50" x2={nx} y2={ny} />
      <circle className="hub" cx="50" cy="50" r="5" />
    </svg>
  );
}
