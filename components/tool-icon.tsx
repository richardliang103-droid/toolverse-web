import type { ReactNode } from "react";
import type { Tool } from "@/lib/tools";

// Small ink drawings share the toolbox palette. A new tool can use its
// manifest symbol until it has an illustration.
const ink = "#212831";
const paper = "#fff9e9";
const red = "#f16b50";
const rose = "#ffb29a";
const blue = "#6393d8";
const sky = "#b7def1";
const green = "#77bda4";
const lilac = "#bcaadf";

const photo = (
  <g>
    <rect x="6" y="11" width="50" height="41" rx="4" fill={paper} />
    <path d="M11 16h40v31H11Z" fill={sky} strokeWidth="1.8" />
    <circle cx="40" cy="24" r="5" fill={red} stroke="none" />
    <path d="m11 39 13-15 12 14 7-5 8 7v7H11Z" fill={green} strokeWidth="2" />
    <path d="m18 31 6-7 6 7-4-1-2 3-2-3Z" fill={paper} strokeWidth="1.5" />
  </g>
);

const page = (
  <g>
    <path d="M11 8q0-3 3-3h26l13 13v38q0 3-3 3H14q-3 0-3-3Z" fill={paper} />
    <path d="M40 5v13h13Z" fill={sky} />
  </g>
);

const pencil = (
  <g transform="rotate(38 45 37)">
    <path d="M40 15h11v35l-5.5 10L40 50Z" fill="#ffd29c" />
    <path d="M40 15h11v35H40z" fill={red} />
    <path d="M40 22h11v5H40z" fill={paper} />
    <path d="M45.5 28v16" strokeWidth="1.5" />
  </g>
);

const gift = (
  <g>
    <path d="M31 21C16 20 12 6 21 6c7 0 9 10 10 15Zm1 0C33 9 40 3 46 8c7 7-7 13-14 13Z" fill={red} />
    <rect x="10" y="27" width="43" height="30" rx="3" fill={rose} />
    <rect x="6" y="20" width="51" height="12" rx="2" fill={paper} />
    <path d="M26 20h11v37H26Z" fill={red} />
  </g>
);

const drawings: Record<string, ReactNode> = {
  lottery: (
    <>
      <path d="M26 43h12l7 14H19Z" fill={blue} />
      <path d="M15 58h34" strokeWidth="3.5" />
      <circle cx="32" cy="28" r="23" fill={paper} />
      <g transform="translate(32 28)">
        <path d="M-19 0A19 19 0 0 1-13.44-13.44L0 0V-19A19 19 0 0 1 13.44-13.44L0 0h19A19 19 0 0 1 13.44 13.44L0 0v19A19 19 0 0 1-13.44 13.44L0 0Z" fill={red} strokeWidth="1.8" />
        <circle r="19" strokeWidth="1.8" />
        <circle r="5" fill={sky} />
      </g>
      <path d="M26 3h12l-6 12Z" fill={ink} />
      <path d="m55 9 3-4m-1 10 5-1M6 42l-4 2" />
    </>
  ),
  "background-remover": (
    <g transform="rotate(-7 32 32)">
      {photo}
      <path d="M31 11h22q3 0 3 3v35q0 3-3 3H31Z" fill={paper} />
      <path d="M32 13h8v9h8v-9h7v9h-7v10h7v9h-7v9h-8v-9h-8v-9h8V22h-8Zm8 19v9h8v-9Z" stroke="none" fill="#bfc7ca" />
      <path d="M31 7v50" strokeDasharray="4 4" />
      <path d="M53 4q0 9 9 10-9 1-9 10-1-9-10-10 9-1 10-10Z" fill={red} strokeWidth="2" />
    </g>
  ),
  "ai-flowchart": (
    <>
      <path d="M32 18v13H16v13m16-13h16v13" strokeWidth="3" />
      <rect x="18" y="5" width="28" height="15" rx="4" fill={blue} />
      <rect x="4" y="42" width="23" height="15" rx="3" fill={green} />
      <path d="m48 39 13 10-13 11-13-11Z" fill={rose} />
      <circle cx="32" cy="31" r="4" fill={paper} />
    </>
  ),
  gantt: (
    <>
      <rect x="5" y="10" width="54" height="45" rx="5" fill={paper} />
      <path d="M5 21v-6q0-5 5-5h44q5 0 5 5v6Z" fill={lilac} />
      <path d="M17 6v9m30-9v9M13 28h3m-3 9h3m-3 9h3" />
      <path d="M24 28h11m-3 9h16m-6 9h9" stroke={blue} strokeWidth="5" />
      <path d="M24 44V25m13 15V29m13 17V36" strokeWidth="1.2" />
    </>
  ),
  "equity-chart": (
    <>
      <path d="M15 23v7h34v-7M32 30v10" strokeWidth="3" />
      <circle cx="15" cy="14" r="10" fill={sky} />
      <circle cx="49" cy="14" r="10" fill={rose} />
      <path d="M16 58V39h12V34h18v24Z" fill={paper} />
      <path d="M28 39v19m-6-13v1m0 5v1m12-11h6m-6 6h6m-29 11h41" />
    </>
  ),
  "operations-chart": (
    <>
      <path d="M11 23C17 9 36 4 48 12l-8 3m8-3-3-8M53 41C47 55 28 60 16 52l8-3m-8 3 3 8" />
      <path d="M4 27h15v14H4Z" fill={green} />
      <path d="M45 23h15v14H45Z" fill={rose} />
      <path d="M19 34h26" strokeDasharray="3 4" />
      <path d="M23 25h18v18H23Zm0 0 9-6 9 6" fill={sky} />
      <path d="M32 25v6" />
    </>
  ),
  "random-groups": (
    <>
      <path d="M21 14h22m-6-6 6 6-6 6M43 51H21m6-6-6 6 6 6" />
      <path d="M5 43v-4a11 11 0 0 1 22 0v4Z" fill={blue} />
      <path d="M37 43v-4a11 11 0 0 1 22 0v4Z" fill={green} />
      <circle cx="16" cy="23" r="8" fill={paper} />
      <circle cx="48" cy="23" r="8" fill={rose} />
    </>
  ),
  "image-compressor": (
    <>
      <g transform="translate(6 6) scale(.8)">{photo}</g>
      <path d="M4 4l12 12M6 16h10V6m43 53L47 47m9 0h-9v10M4 59l12-12M6 47h10v10M59 4 47 16m9 0h-9V6" strokeWidth="3.4" />
    </>
  ),
  "qr-code": (
    <>
      <rect x="6" y="6" width="52" height="52" rx="6" fill={paper} />
      <path d="M13 13h14v14H13Zm24 0h14v14H37ZM13 37h14v14H13Z" fill={green} />
      <path d="M20 20h.1M44 20h.1M20 44h.1M36 36h6v6h8v7m-15-7v8h6m9-14v1" strokeWidth="4" />
    </>
  ),
  "countdown-timer": (
    <>
      <path d="M32 8v7M49 21l5-6m-3-3 6 6" strokeWidth="4" />
      <rect x="25" y="3" width="14" height="6" rx="2" fill={red} />
      <circle cx="32" cy="36" r="23" fill={rose} />
      <circle cx="32" cy="36" r="18" fill={paper} />
      <path d="M32 21a15 15 0 0 1 13 23l-13-8Z" fill={red} stroke="none" />
      <path d="M32 24v12l10 6" strokeWidth="3" />
    </>
  ),
  "pdf-toolkit": (
    <>
      <rect x="5" y="14" width="38" height="42" rx="3" transform="rotate(-9 24 35)" fill={sky} />
      <g transform="translate(4 -2)">{page}</g>
      <rect x="10" y="24" width="49" height="23" rx="3" fill={red} />
      <path d="M17 41V30h5a3 3 0 0 1 0 6h-5m14-6v11h3a5.5 5.5 0 0 0 0-11Zm14 11V30h7m-7 6h5" stroke={paper} />
    </>
  ),
  "text-cleaner": (
    <>
      <path d="M6 54h52m-17-7h4m5-4h2M6 11h18M6 19h11" />
      <path d="M9 44q-3-3 0-6l28-30q3-3 6 0l14 14q3 3 0 6L33 54H19Z" fill={rose} />
      <path d="m24 22 13-14q3-3 6 0l14 14q3 3 0 6L44 42Z" fill={blue} />
      <path d="m29 17 20 20m-9-23 10 10" stroke={paper} />
    </>
  ),
  "exif-cleaner": (
    <>
      <g transform="translate(0 -4) scale(.92)">{photo}</g>
      <path d="m45 28 14 5v9q0 11-14 17-14-6-14-17v-9Z" fill={green} />
      <path d="m39 42 4 4 9-9" strokeWidth="3" />
    </>
  ),
  "chinese-converter": (
    <>
      <rect x="4" y="6" width="32" height="33" rx="5" fill={paper} />
      <rect x="28" y="25" width="32" height="33" rx="5" fill={rose} />
      <g textAnchor="middle" fontWeight="bold" fontSize="20" stroke="none" fill={ink}>
        <text x="20" y="29">繁</text>
        <text x="44" y="49">简</text>
      </g>
      <path d="M44 10h9v8m-4-3 4 3 4-3M20 54h-9v-8m-4 3 4-3 4 3" />
    </>
  ),
  "favicon-generator": (
    <>
      <rect x="5" y="10" width="54" height="44" rx="5" fill={paper} />
      <path d="M5 22v-7q0-5 5-5h44q5 0 5 5v7Z" fill={sky} />
      <path d="M11 16h.1m6 0h.1m6 0h.1" strokeWidth="3.2" />
      <path d="m32 25 4 8 9 1-7 6 2 9-8-4-8 4 2-9-7-6 9-1Z" fill={red} />
    </>
  ),
  "image-crop": (
    <>
      <g transform="translate(7 8) scale(.8)">{photo}</g>
      <path d="M13 5v46h46M5 13h46v46" strokeWidth="6.5" />
      <path d="M13 5v46h46M5 13h46v46" stroke={paper} strokeWidth="2.3" />
    </>
  ),
  "text-compare": (
    <>
      <rect x="5" y="7" width="34" height="41" rx="4" fill={rose} />
      <path d="M13 17h18M13 24h15m-15 10h9" />
      <rect x="25" y="18" width="34" height="40" rx="4" fill={paper} />
      <path d="M32 26h19M32 33h12" />
      <circle cx="47" cy="47" r="12" fill={green} />
      <path d="M41 47h12m-6-6v12" />
    </>
  ),
  "document-to-markdown": (
    <>
      <g transform="translate(-4 0) scale(.9)">{page}<path d="M20 18h10m-10 8h21m-21 8h12" /></g>
      <rect x="21" y="32" width="40" height="25" rx="3" fill={sky} />
      <path d="M28 50V39l6 7 6-7v11m12-11v11m-5-5 5 5 5-5" strokeWidth="3" />
    </>
  ),
  "markdown-editor": (
    <>
      {page}
      <path d="M19 31V18l6 7 6-7v13m-12 8h13m-13 8h8" />
      {pencil}
    </>
  ),
  "csv-editor": (
    <>
      <rect x="5" y="9" width="54" height="46" rx="4" fill={paper} />
      <path d="M6 22h52v-9q0-4-4-4H10q-4 0-4 4Z" fill={green} />
      <path d="M22 22v33m18-33v33M5 33h54M5 44h54" strokeWidth="2" />
      <rect x="22" y="33" width="18" height="11" fill={sky} />
      <path d="M12 16h9" />
    </>
  ),
  "image-converter": (
    <>
      <g transform="translate(9 8) scale(.74)">{photo}</g>
      <path d="M11 18A26 26 0 0 1 51 13l-1-8m1 8-9 1M53 46A26 26 0 0 1 13 51l1 8m-1-8 9-1" strokeWidth="3.1" />
    </>
  ),
  "audio-trimmer": (
    <>
      <rect x="5" y="12" width="54" height="40" rx="5" fill={paper} />
      <path d="M17 12h30v40H17Z" fill={lilac} />
      <path d="M11 30v5m7-10v14m7-18v22m7-16v10m7-17v24m7-20v16m7-12v8" strokeWidth="2.8" />
      <path d="M17 7v50m30-50v50" strokeDasharray="3 4" />
    </>
  ),
  calendar: (
    <>
      <rect x="6" y="10" width="52" height="46" rx="5" fill={paper} />
      <path d="M6 23v-8q0-5 5-5h42q5 0 5 5v8Z" fill={red} />
      <path d="M18 6v10M46 6v10" strokeWidth="4.5" />
      <path d="M17 32h.1m10 0h.1m10 0h.1m10 0h.1M17 41h.1m10 0h.1m20 0h.1M17 49h.1m10 0h.1" strokeWidth="4" />
      <circle cx="37" cy="41" r="5" fill={rose} strokeWidth="2" />
    </>
  ),
  "live-quiz": (
    <>
      <path d="M5 12q0-5 5-5h35q5 0 5 5v22q0 5-5 5H24L13 49V39h-3q-5 0-5-5Z" fill={lilac} />
      <path d="M19 19c0-9 15-8 14 0 0 4-6 4-6 8m0 5h.1" strokeWidth="3.6" />
      <path d="M33 34q0-4 4-4h19q4 0 4 4v15q0 4-4 4h-2v6l-7-6H37q-4 0-4-4Z" fill={paper} />
      <path d="m41 42 4 4 7-9" stroke={ink} strokeWidth="3" />
    </>
  ),
  "event-lottery": (
    <>
      {gift}
      <path d="M5 6v9M1 11h9m45-2v8m-4-4h8" strokeWidth="2" />
      <circle cx="49" cy="47" r="13" fill={sky} />
      <path d="m49 39 2 5 6 1-4 4 1 5-5-3-5 3 1-5-4-4 6-1Z" fill={paper} strokeWidth="1.7" />
    </>
  ),
  "subtitle-editor": (
    <>
      <rect x="4" y="10" width="56" height="44" rx="5" fill={sky} />
      <path d="m27 18 13 8-13 8Z" fill={paper} />
      <path d="M12 41h12m5 0h21M17 47h16m5 0h7" strokeWidth="3" />
    </>
  ),
  "quote-builder": (
    <>
      {page}
      <path d="M19 16h11M19 25h24m-24 8h16m-16 8h9m-9 8h7" />
      <circle cx="46" cy="45" r="14" fill={green} />
      <path d="M50 39h-6a3 3 0 0 0 0 6h4a3 3 0 0 1 0 6h-6m4-14v16" strokeWidth="2.3" />
    </>
  ),
  "screenshot-beautifier": (
    <>
      <rect x="5" y="9" width="54" height="46" rx="5" fill={lilac} />
      <g transform="translate(12 12) scale(.65)">{photo}</g>
      <path d="M50 4q1 10 11 12-10 1-11 12-2-11-12-12Q48 15 50 4Z" fill={paper} />
    </>
  ),
  "expense-splitter": (
    <>
      <path d="M14 31 8 41h40m-17-9 11 9-11 9" strokeWidth="3" />
      <circle cx="22" cy="22" r="16" fill={green} />
      <path d="M27 15h-7a3.5 3.5 0 0 0 0 7h4a3.5 3.5 0 0 1 0 7h-7m5-17v20" />
      <circle cx="46" cy="45" r="13" fill={rose} />
      <path d="M41 45h10" />
    </>
  ),
  bingo: (
    <>
      <rect x="7" y="7" width="49" height="49" rx="6" fill={paper} />
      <path d="M24 8v46M40 8v46M8 24h46M8 40h46" strokeWidth="2" />
      <circle cx="16" cy="16" r="5" fill={red} />
      <circle cx="32" cy="32" r="5" fill={blue} />
      <circle cx="48" cy="48" r="5" fill={green} />
      <path d="m11 11 41 41" strokeWidth="3" />
    </>
  ),
  "secret-santa": (
    <g transform="rotate(-8 32 32)">
      {gift}
      <path d="M7 50V33h27v17Z" fill={paper} />
      <path d="m8 34 13 9 12-9" />
    </g>
  ),
  "tournament-bracket": (
    <>
      <path d="M7 13h11v38H7m11-19h9m30-19H46v38h11M46 32h-9" />
      <path d="M4 9h8v8H4ZM4 47h8v8H4Z" fill={rose} />
      <path d="M52 9h8v8h-8Zm0 38h8v8h-8Z" fill={sky} />
      <path d="M22 20h20c0 10-3 17-10 17s-10-7-10-17Z" fill={green} />
      <path d="M32 37v7m-6 1h12" strokeWidth="3.2" />
    </>
  ),
  "raffle-tickets": (
    <g transform="rotate(-17 32 32)">
      <path d="M5 15h54v11a6 6 0 0 0 0 12v11H5V38a6 6 0 0 0 0-12Z" fill={rose} />
      <path d="M42 16v32" strokeDasharray="3 4" />
      <path d="m25 21 3 7 8 1-6 6 2 7-7-4-7 4 2-7-6-6 8-1Z" fill={paper} strokeWidth="2" />
    </g>
  ),
};

export function ToolIcon({ tool }: { tool: Pick<Tool, "slug" | "symbol"> }) {
  const drawing = drawings[tool.slug];
  return (
    <span className="compact-tool-icon" aria-hidden="true">
      {drawing ? (
        <svg viewBox="0 0 64 64" fill="none" stroke={ink} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          {drawing}
        </svg>
      ) : tool.symbol}
    </span>
  );
}
