// Lista real: filtros combinados, siguiente fecha, guardados, búsqueda sin tildes, teclado
export default async ({ abrir, ok, quieto }) => {
  const R = { real: true, reloj: '2026-12-25T20:00:00Z' };
  const p = await abrir('?vista=lista', 1280, 800, R); const n = async () => +(await p.locator('.l-cab output').innerText());
  const todo = await n(); ok('130 conciertos aprox.', todo > 100, todo);
  await p.getByRole('button', { name: 'Hoy', exact: true }).click(); const hoy = await n(); ok('hoy filtra', hoy >= 3 && hoy < 10, hoy);
  await p.locator('.filtros select').selectOption('Metal'); await p.waitForTimeout(100); ok('sin resultados explica', await p.locator('.vacia').isVisible()); const t = await p.locator('.vacia').innerText(); ok('ofrece la siguiente fecha', /siguiente fecha/.test(t), t);
  await p.locator('.vacia .pri').click(); await p.waitForTimeout(100); ok('aplica fecha y conserva género', (await n()) >= 1 && (await p.locator('.filtros select').inputValue()) === 'Metal'); ok('filtros en la URL', /genero=Metal/.test(p.url()), p.url());
  await p.locator('.filtros select').selectOption(''); await p.getByRole('button', { name: '90 días' }).click(); await p.waitForTimeout(80);
  await p.keyboard.press('/'); ok('/ enfoca la búsqueda', await p.evaluate(() => document.activeElement.matches('#buscador input')));
  await p.keyboard.type('quinones'); await p.waitForTimeout(350); ok('Quiñones sin tilde', /Miryam Quiñones/.test(await p.locator('#lista').innerText()), await p.locator('#lista').innerText());
  await p.keyboard.press('Escape'); await p.waitForTimeout(100); await p.fill('#buscador input', ''); await p.waitForTimeout(300);
  await p.fill('#buscador input', 'Pardo Bazán'); await p.waitForTimeout(300); ok('sala municipal encontrada', /Pardo Bazán/.test(await p.locator('#buscador, #lista').allInnerTexts().then((x) => x.join()))); await p.fill('#buscador input', ''); await p.waitForTimeout(300); await p.keyboard.press('Escape');
  const cz = p.locator('.fila .cz').first(); await cz.click(); ok('guardado marcado', (await cz.getAttribute('aria-pressed')) === 'true'); await p.reload(); await quieto(p); await p.locator('.filtros').getByRole('button', { name: 'Guardados' }).click(); await p.waitForTimeout(80); ok('guardado persiste tras recargar', (await n()) === 1, await n());
  await p.getByRole('button', { name: 'Cerca de…' }).click(); await p.waitForTimeout(200); const d = await p.locator('dialog[open], .menu, #emergentes').first().innerText(); ok('radio desde estación o GPS', /0,5/.test(d) && /10 km/.test(d), d.slice(0, 300));
  ok('sin GPS sin permiso', !p.pet.some((u) => /geo|locat/.test(u) && !/datos/.test(u))); ok('la lista no pide 3D ni ciudad', !p.pet.some((u) => /ciudad\/|escena\/|gl\/motor/.test(u)), p.pet.filter((u) => /ciudad|escena|gl\//.test(u)));
  ok('sin errores', !p.err.length, p.err);
};
