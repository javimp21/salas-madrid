export default async ({ abrir, ok, quieto }) => {
  // Último metro con la red de ejemplo del briefing
  const p = await abrir('?sala=riviera&ficha=1', 1440, 900, { red: 'red-riviera.json' }); const c = await p.evaluate(() => desvelo.datos.conciertos.find((c) => c.sala === 'riviera').id); await p.goto((process.env.DESVELO || 'http://127.0.0.1:4173/') + '?concierto=' + encodeURIComponent(c)); await quieto(p);
  const v = p.locator('.vuelta, .v-sim').first(); const caja = () => p.evaluate(() => document.querySelector('.v-tit').closest('section,div').innerText); console.log('   ', (await caja()).replace(/\n+/g, ' | ').slice(0, 420)); void v;
  const s = p.getByLabel('Probar salida'), w = p.getByLabel('Paseo (min)'); await s.fill('01:10'); await p.waitForTimeout(80); let t = await caja(); ok('salir 01:10 → −2', /[−-]2|2 min/.test(t.split('\n').slice(0, 5).join(' ')), t.slice(0, 300)); await w.fill('12'); await p.waitForTimeout(80); t = await caja(); ok('con 12 min → +3', /3 min/.test(t.split('\n').slice(0, 5).join(' ')), t.slice(0, 300)); await p.locator('.v-sim').scrollIntoViewIfNeeded(); await p.screenshot({ path: 'ultimo-metro-f1.png' });
  await p.getByRole('button', { name: 'Restablecer' }).click(); await p.waitForTimeout(80); ok('restablece', /01:08/.test(await caja()), await caja()); ok('sin errores', p.err.length === 0, p.err);
};
