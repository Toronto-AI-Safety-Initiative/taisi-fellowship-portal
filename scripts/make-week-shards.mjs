// Draws public/site/shard-week-0.svg ... shard-week-6.svg for the public
// curriculum: the intro fellowship's shard (shard-4 on taisi.ca) split into
// seven pieces, one per week. Each week's file has that week's piece and every
// earlier week's painted in (this week's with an extra glaze) and the later
// ones faint, so the shard fills in as the fellowship goes on. Same painted style
// (filters) as the site's shards. Run: node scripts/make-week-shards.mjs
import { writeFileSync } from "node:fs";

// shard-4's triangle (its fourth point, 186.5,107.6, sits on the top edge).
const A = [51.7, 44], C = [348.3, 183.9], D = [209.6, 356];
const lerp = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
const T1 = lerp(A, C, 0.36), T2 = lerp(A, C, 0.68);
const L1 = lerp(A, D, 0.42), L2 = lerp(A, D, 0.74);
const R1 = lerp(C, D, 0.42);
const M1 = lerp(lerp(T1, L1, 0.5), T2, 0.32);
const M2 = lerp(lerp(L2, R1, 0.5), M1, 0.22);

// Week order: from the top corner, along the top, then down to the tip.
const pieces = [
  [A, T1, M1, L1],
  [T1, T2, M1],
  [T2, C, R1],
  [T2, R1, M2, M1],
  [L1, M1, M2, L2],
  [M2, R1, D],
  [L2, M2, D],
];

// Each piece nudged out from the middle a little, so the cracks show.
const G = [(A[0] + C[0] + D[0]) / 3, (A[1] + C[1] + D[1]) / 3];
const spread = (pts) => {
  const c = pts.reduce((s, p) => [s[0] + p[0] / pts.length, s[1] + p[1] / pts.length], [0, 0]);
  const v = [c[0] - G[0], c[1] - G[1]], len = Math.hypot(...v) || 1;
  return pts.map((p) => [p[0] + (v[0] / len) * 7, p[1] + (v[1] / len) * 7]);
};
const pts = (p) => p.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");

const filter = (id, seed, scale) => `  <filter id="${id}" x="-25%" y="-25%" width="150%" height="150%" color-interpolation-filters="sRGB">
    <feTurbulence type="fractalNoise" baseFrequency="0.022" numOctaves="4" seed="${seed}" result="n"/>
    <feDisplacementMap in="SourceGraphic" in2="n" scale="${scale}" xChannelSelector="R" yChannelSelector="G" result="d"/>
    <feTurbulence type="fractalNoise" baseFrequency="0.012" numOctaves="3" seed="${seed + 3}" result="blot"/>
    <feColorMatrix in="blot" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 2.1 -0.5" result="blotA"/>
    <feComposite in="d" in2="blotA" operator="arithmetic" k1="0.65" k2="0.4" result="uneven"/>
    <feTurbulence type="fractalNoise" baseFrequency="0.42" numOctaves="2" seed="${seed + 5}" result="g"/>
    <feColorMatrix in="g" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -0.9 1.3" result="gA"/>
    <feComposite in="uneven" in2="gA" operator="in" result="grain"/>
    <feGaussianBlur in="d" stdDeviation="3" result="b"/>
    <feComposite in="d" in2="b" operator="out" result="edge"/>
    <feMerge><feMergeNode in="grain"/><feMergeNode in="edge"/></feMerge>
  </filter>`;

for (let week = 0; week < pieces.length; week++) {
  const shapes = pieces
    .map((p, i) => {
      const poly = pts(spread(p));
      if (i < week) return `  <g filter="url(#w1)"><polygon points="${poly}" fill="#FF9F03" fill-opacity="0.6"/></g>`;
      return i === week
        ? `  <g filter="url(#w1)"><polygon points="${poly}" fill="#FF9F03" fill-opacity="0.72"/></g>
  <g filter="url(#w2)" style="mix-blend-mode:multiply"><polygon points="${poly}" fill="#FFB21F" fill-opacity="0.34"/></g>`
        : `  <g filter="url(#w1)"><polygon points="${poly}" fill="#FF9F03" fill-opacity="0.2"/></g>`;
    })
    .join("\n");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" aria-hidden="true">
<defs>
${filter("w1", 28 + week * 7, 9)}
${filter("w2", 44 + week * 7, 12)}
  <filter id="s1" x="-20%" y="-20%" width="140%" height="140%">
    <feTurbulence type="fractalNoise" baseFrequency="0.03" numOctaves="3" seed="52" result="n"/>
    <feDisplacementMap in="SourceGraphic" in2="n" scale="6" xChannelSelector="R" yChannelSelector="G"/>
  </filter></defs>
<g transform="rotate(10 200.0 200.0)">
${shapes}
  <g filter="url(#s1)"><line x1="186.5" y1="107.6" x2="348.3" y2="183.9" stroke="#7B3FBA" stroke-width="6" stroke-linecap="round" stroke-opacity="0.7"/></g>
</g>
</svg>
`;
  writeFileSync(new URL(`../public/site/shard-week-${week}.svg`, import.meta.url), svg);
}
console.log(`wrote ${pieces.length} week shards`);
