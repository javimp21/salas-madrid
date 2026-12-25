// Dos dedos en el mapa y en la sala, con eventos táctiles reales del navegador
export default async ({ abrir, ok, quieto }) => {
  const m = await abrir('', 390, 844, { real: true, reloj: '2026-12-25T20:00:00Z', movil: true }); const s = await m.context().newCDPSession(m);
  const T = (type, ps) => s.send('Input.dispatchTouchEvent', { type, touchPoints: ps.map(([x, y], id) => ({ x, y, id })) }); const cam = () => m.evaluate(() => { const c = desvelo.mapa.camara; return { r: c.rumbo, d: c.dist, i: c.incl, x: c.x, y: c.y }; });
  const gesto = async (A, B, n = 6) => { await T('touchStart', A); for (let i = 1; i <= n; i++) await T('touchMove', A.map((a, k) => [a[0] + (B[k][0] - a[0]) * i / n, a[1] + (B[k][1] - a[1]) * i / n])); await T('touchEnd', []); await quieto(m); };
  const a = await cam(); await gesto([[195, 450], [195, 470]], [[195, 330], [195, 590]]); const b = await cam(); ok('pinza acerca', b.d < a.d * .7, [a, b]);
  await gesto([[110, 460], [280, 460]], [[195, 375], [195, 545]], 8); const c = await cam(); ok('dos dedos giran', Math.abs(c.r - b.r) > 40, [b, c]);
  await gesto([[150, 520], [240, 520]], [[150, 400], [240, 400]], 8); const d = await cam(); ok('dos dedos inclinan', Math.abs(d.i - c.i) > 4, [c, d]);
  await gesto([[195, 420]], [[120, 500]]); const e = await cam(); ok('un dedo desplaza sin girar', Math.abs(e.r - d.r) < .01 && Math.hypot(e.x - d.x, e.y - d.y) > 5, [d, e]);
  ok('la página no se amplía', (await m.evaluate(() => visualViewport.scale)) === 1); ok('sin errores', !m.err.length, m.err); await m.screenshot({ path: 'dos-dedos-q8.png' });
};
