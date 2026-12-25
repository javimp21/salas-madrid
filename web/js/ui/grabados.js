// Ilustraciones propias cuando no hay una foto con licencia clara.
import { svg } from '../nucleo/dom.js';
const COL = [['#c46a43', '#f3d9b4', '#2b1712'], ['#2f5b73', '#e9d8b8', '#0f1d28'], ['#8f3f3a', '#f1d2ae', '#26110f'], ['#4d6a55', '#eadfbd', '#131f18'], ['#b98a3c', '#f6e6c4', '#2a1d0c'], ['#3b6468', '#eddcc0', '#10201f']];
const ras = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const lin = (x1, y1, x2, y2, w = 1.5) => svg('path', { d: `M${x1} ${y1}L${x2} ${y2}`, 'stroke-width': w });
const F = [
  (a) => [svg('circle', { cx: 160, cy: 92, r: 66, fill: a[2] }), ...ras(9, (i) => svg('circle', { cx: 160, cy: 92, r: 24 + i * 4.8, fill: 'none', 'stroke-width': i % 3 ? .7 : 1.5, opacity: .75 })), svg('circle', { cx: 160, cy: 92, r: 20, fill: a[0] }), svg('circle', { cx: 160, cy: 92, r: 3, fill: a[1] }), svg('path', { d: 'M262 26c4 40-10 62-44 78l-14 4', 'stroke-width': 5, fill: 'none' }), svg('circle', { cx: 262, cy: 26, r: 9, fill: a[1] })],
  (a) => [svg('rect', { x: 78, y: 36, width: 164, height: 108, rx: 9, fill: a[2], 'stroke-width': 3 }), svg('rect', { x: 94, y: 50, width: 132, height: 52, rx: 4, fill: a[1] }), ...ras(3, (i) => lin(102, 58 + i * 7, 218, 58 + i * 7, 1)), svg('rect', { x: 118, y: 76, width: 84, height: 22, rx: 11, fill: a[2] }), ...[132, 188].map((x) => svg('circle', { cx: x, cy: 87, r: 8, fill: a[0], 'stroke-width': 3 })), svg('path', { d: 'M108 144l9-26h86l9 26', 'stroke-width': 2.5, fill: a[0] })],
  (a) => [svg('path', { d: 'M40 60q110-30 240 0v84H40z', fill: a[2] }), ...ras(11, (i) => svg('rect', { x: 48 + i * 20.5, y: 74, width: 19, height: 70, fill: a[1], 'stroke-width': 1 })), ...[0, 1, 3, 4, 5, 7, 8].map((i) => svg('rect', { x: 62 + i * 20.5, y: 74, width: 11, height: 42, fill: a[2], 'stroke-width': 1 }))],
  (a) => [svg('path', { d: 'M150 20h40l14 34h-68z', fill: a[2], 'stroke-width': 3 }), svg('path', { d: 'M138 56h64l86 124H52z', fill: a[1], opacity: .3, stroke: 'none' }), ...ras(8, (i) => lin(142 + i * 8, 58, 62 + i * 30, 172, 1)), svg('path', { d: 'M170 20V6', 'stroke-width': 5 })],
  (a) => [svg('rect', { x: 136, y: 16, width: 48, height: 82, rx: 24, fill: a[2], 'stroke-width': 3 }), ...ras(8, (i) => lin(140, 30 + i * 7, 180, 30 + i * 7, 1.2)), ...ras(5, (i) => lin(144 + i * 8, 22, 144 + i * 8, 84, 1)), svg('path', { d: 'M122 74v10a38 38 0 0 0 76 0V74M160 122v36M132 160h56', 'stroke-width': 4, fill: 'none' })],
  (a) => [svg('path', { d: 'M118 86c20-12 28 2 44-6s30 4 26 24 6 18 2 38-34 34-60 28-40-26-38-48 8-24 26-36z', fill: a[0], 'stroke-width': 3 }), svg('circle', { cx: 142, cy: 126, r: 15, fill: a[2] }), svg('path', { d: 'M150 112 262 22l10 11-112 92z', fill: a[2], 'stroke-width': 2 }), svg('path', { d: 'M258 14l22 24 12-10-20-22z', fill: a[0], 'stroke-width': 2 }), ...ras(4, (i) => lin(126 + i * 3, 142 + i * 3, 262 + i * 3, 23 + i * 3, .8))],
];
export function grabado(semilla) {
  let s = 7; for (const c of semilla) s = (s * 31 + c.charCodeAt(0)) >>> 0;
  const a = COL[s % COL.length], f = F[(s >>> 5) % F.length];
  return svg('svg', { viewBox: '0 0 320 180', class: 'gr', preserveAspectRatio: 'xMidYMid slice', 'aria-hidden': 'true', stroke: a[1], fill: 'none', 'stroke-linecap': 'round' },
    svg('rect', { width: 320, height: 180, fill: a[0], stroke: 'none' }), svg('g', { opacity: .3, 'stroke-width': 1, stroke: a[2] }, ras(38, (i) => svg('path', { d: `M${-40 + i * 11} 180L${40 + i * 11} 0` }))), f(a));
}
