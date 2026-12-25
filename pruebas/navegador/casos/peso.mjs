// Peso real de cada entrada
export default async ({ b: nav, ok, quieto }) => {
  const U = [['Madrid escritorio', '', 1440, 900], ['Madrid móvil', '', 390, 844, 1], ['Arena directa', '?sala=arena&dentro=1&zona=berro', 390, 844, 1], ['Riviera dentro', '?sala=riviera&dentro=1', 390, 844, 1], ['Lista', '?vista=lista', 390, 844, 1]];
  for (const [n, u, w, h, m] of U) {
    const p = await (await nav.newContext({ viewport: { width: w, height: h }, hasTouch: !!m, isMobile: !!m, reducedMotion: 'reduce', deviceScaleFactor: m ? 2 : 1 })).newPage(); await p.clock.setFixedTime(new Date('2026-12-25T20:00:00Z'));
    let t = 0, k = 0; const g = [];
    p.context().on('requestfinished', async (r) => { const z = await r.sizes().catch(() => null); if (!z) return; const n = z.responseBodySize + z.responseHeadersSize; t += n; k++; g.push([n, r.url().split('/').pop()]); });
    await p.goto((process.env.DESVELO || 'http://127.0.0.1:4173/') + u); await quieto(p); await p.waitForTimeout(500); g.sort((a, b) => b[0] - a[0]); console.log('   peso', n, (t / 1e6).toFixed(2), 'MB', k, 'peticiones', g.slice(0, 9).map(([b, f]) => `${f} ${(b / 1e3).toFixed(0)}`).join(', ')); await p.context().close();
  }
  ok('medido', true);
};
