// Temas, teclado, dos dedos, vuelo animado y movimiento reducido
export default async ({ b, abrir, ok, quieto }) => {
  const R = { real: true, reloj: '2026-12-25T20:00:00Z' };
  const p = await abrir('', 1280, 760, R);
  await p.keyboard.press('Tab'); ok('primer foco: Saltar al mapa', /Saltar al mapa/.test(await p.evaluate(() => document.activeElement.innerText))); await p.screenshot({ path: 'teclado-y-temas-q6.png' }); await p.keyboard.press('Enter'); ok('salta al mapa', (await p.evaluate(() => document.activeElement.id)) === 'mapa');
  const f = []; for (let i = 0; i < 14; i++) { await p.keyboard.press('Tab'); f.push(await p.evaluate(() => { const e = document.activeElement, c = getComputedStyle(e); if (e.matches('#buscador input')) return ['b', getComputedStyle(e.closest('.caja')).borderTopColor === 'rgb(255, 173, 120)' || getComputedStyle(e.closest('.caja')).borderTopColor]; return [e.getAttribute('aria-label') || e.innerText?.replace(/\s+/g, ' ').slice(0, 24) || e.tagName, c.outlineStyle !== 'none' || c.boxShadow !== 'none']; })); } ok('foco visible y con nombre', f.every(([n, v]) => n && v), f.filter(([n, v]) => !n || !v));
  for (const t of ['rojo', 'azul']) { await p.locator('#capsula button').last().click(); await p.waitForTimeout(150); const n = t === 'rojo' ? /cartel/i : /glaciar/i; await p.locator('#emergentes button, dialog[open] button, .menu button').filter({ hasText: n }).first().click(); await p.waitForTimeout(150); await p.keyboard.press('Escape'); await quieto(p); await p.screenshot({ path: `q7${t}.png` }); ok(`tema ${t}`, (await p.evaluate(() => document.documentElement.dataset.tema)) !== 'cobre', await p.evaluate(() => document.documentElement.dataset.tema)); }
  const k = await p.evaluate(() => document.documentElement.dataset.tema); await p.reload(); await quieto(p); ok('tema persistente', (await p.evaluate(() => document.documentElement.dataset.tema)) === k);
  ok('sin errores', !p.err.length, p.err); await p.context().close();
};
