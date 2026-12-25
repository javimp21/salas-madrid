// Recorrido completo con datos reales
export default async ({ abrir, ok, quieto }) => {
  const p = await abrir('?vista=lista', 1440, 900, { real: true, reloj: '2026-12-25T20:00:00Z' });
  await p.fill('#buscador input', 'Tanxugueiras'); await p.waitForTimeout(350); await p.locator('.fila h3 button').first().click(); await quieto(p); await p.screenshot({ path: 'recorrido-completo-q1.png' });
  const f = await p.locator('#panel').innerText(); ok('ficha con horas separadas', /19:30/.test(f) && /21:00/.test(f) && /No consta/.test(f), f.slice(0, 500)); ok('metro de sábado por Puerta del Ángel', /Puerta del Ángel/.test(f) && /01:15/.test(f), f.slice(0, 900)); ok('crédito de la foto', /dr_zoidberg/.test(f));
  await p.locator('#probar-salida').fill('01:10'); await p.waitForTimeout(80); ok('simulador', /sobran 5 min/.test(await p.locator('.vuelta').innerText()), await p.locator('.v-tit').innerText());
  await p.locator('.f-sala').click(); await quieto(p); ok('fachada', (await p.evaluate(() => document.body.dataset.vista)) === 'calle');
  await p.click('[data-foco=cartel]'); await quieto(p); await p.screenshot({ path: 'recorrido-completo-q2.png' }); const li = p.locator('.papel li button'); ok('cinco fechas reales', (await li.count()) === 5, await li.count());
  await p.locator('.papel footer button').last().click(); await quieto(p); const t2 = await p.locator('.papel').innerText(); ok('segunda página con Tanxugueiras', /Tanxugueiras/.test(t2), t2);
  await p.locator('.papel li button', { hasText: 'Tanxugueiras' }).click(); await quieto(p); ok('ficha desde el papel', /Tanxugueiras/.test(await p.locator('#panel h1').innerText())); await p.goBack(); await quieto(p); ok('vuelve a la misma hoja', /Tanxugueiras/.test(await p.locator('.papel').innerText()));
  await p.click('[data-foco=alejar]'); await quieto(p); await p.click('[data-foco=entrar]'); await quieto(p); await p.screenshot({ path: 'recorrido-completo-q3.png' }); ok('interior', (await p.evaluate(() => document.body.dataset.vista)) === 'dentro');
  ok('sin errores', !p.err.length, p.err);
};
