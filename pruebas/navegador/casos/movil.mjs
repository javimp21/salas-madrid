export default async ({ abrir, ok, quieto }) => {
  // Móvil
  const p = await abrir('', 390, 844, { movil: true }); await p.screenshot({ path: 'movil-h1.png' }); await p.locator('#buscador button').first().tap(); await p.waitForTimeout(300); await p.screenshot({ path: 'movil-h2.png' }); await p.keyboard.press('Escape');
  await p.tap('#v-salas'); await p.waitForTimeout(500); await p.screenshot({ path: 'movil-h3.png' }); await p.keyboard.press('Escape'); await p.goto((process.env.DESVELO || 'http://127.0.0.1:4173/') + '?vista=lista'); await quieto(p); await p.screenshot({ path: 'movil-h4.png' }); await p.locator('.fila button').first().tap(); await quieto(p); await p.screenshot({ path: 'movil-h5.png' }); ok('sin desborde horizontal', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); ok('sin errores', !p.err.length, p.err);
};
