export default async ({ abrir, ok, quieto }) => {
  // Reloj, paleta, guardados, temas
  const p = await abrir('', 1440, 900, { reloj: '2026-12-25T11:00:00Z' }); const h = () => p.locator('#reloj').innerText(); const t0 = await h(); ok('de día arranca 7 min antes de la puesta', /17:4\d/.test(t0), t0); ok('avisa de que es hora simulada', !/ahora$/i.test(t0.split('\n')[1] || ''), t0); await p.screenshot({ path: 'reloj-y-guardados-e1.png' });
  await p.getByRole('button', { name: 'Ahora' }).click(); await quieto(p); ok('Ahora vuelve a la hora real', /12:00/.test(await h()), await h());
  const s = p.locator('#reloj input[type=range]').first(); await s.focus(); await p.keyboard.press('ArrowRight'); await quieto(p); ok('cursor por minuto', /12:01/.test(await h()), await h());
  const n = await p.evaluate(() => desvelo.cuantos()); await s.press('End'); await quieto(p); ok('el reloj no quita conciertos', await p.evaluate(() => desvelo.cuantos()) === n); ok('fin de noche +1', /05:59/.test(await h()), await h()); await p.screenshot({ path: 'reloj-y-guardados-e2.png' });
  await p.locator('#reloj button').filter({ has: p.locator('svg') }).last().click(); await p.waitForTimeout(250); await p.screenshot({ path: 'reloj-y-guardados-e3.png' }); await p.keyboard.press('Escape');
  await p.locator('#capsula button').last().click(); await p.waitForTimeout(250); await p.screenshot({ path: 'reloj-y-guardados-e4.png' }); const bt = await p.locator('dialog[open] button, .menu button').allInnerTexts(); console.log('   paleta', bt); 
  ok('sin errores', p.err.length === 0, p.err);
};
