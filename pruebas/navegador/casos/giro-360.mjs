export default async ({ abrir, ok, quieto }) => {
  const p = await abrir('', 900, 560); const r = () => p.evaluate(() => desvelo.mapa.camara.rumbo); const a = await r(); await p.click('#m-360'); await quieto(p);
  for (let i = 0; i < 3; i++) { await p.mouse.move(60, 300); await p.mouse.down(); await p.mouse.move(760, 300, { steps: 2 }); await p.mouse.up(); } await quieto(p); const g = await r(); ok('más de una vuelta sin topes', Math.abs(g - a) > 360, [a, g]); ok('rosa con rumbo', /\d+°/.test(await p.locator('.cardinal').innerText()));
  await p.getByRole('button', { name: 'Girar 30 grados a la derecha' }).click(); await quieto(p); ok('flecha de 30°', Math.abs((await r()) - g - 30) < .5, [g, await r()]); await p.click('#m-360'); await p.click('button[aria-label="Volver al norte"]'); await quieto(p); const f = await r(); ok('brújula al norte', Math.abs(((f % 360) + 540) % 360 - 180) < 1, f); ok('sin errores', !p.err.length, p.err);
};
