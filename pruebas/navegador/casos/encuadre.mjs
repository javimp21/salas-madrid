export default async ({ abrir, ok, quieto }) => {
  // La ficha encuadra sala y paseo, y al cerrarse vuelve el mapa como estaba
  const p = await abrir('', 1440, 900, { red: 'metro.json' }); const cam = () => p.evaluate(() => { const c = desvelo.mapa.camara; return [c.x, c.y, c.dist, c.rumbo, c.incl].map((x) => +x.toFixed(1)); }); const a = await cam();
  await p.fill('#buscador input', 'Clamores'); await p.waitForTimeout(300); await p.screenshot({ path: 'encuadre-g0.png' }); await p.keyboard.press('Escape');
  const id = await p.evaluate(() => desvelo.datos.conciertos.find((c) => c.sala === 'clamores').id); await p.evaluate((i) => desvelo.ir({ concierto: i }), id); await quieto(p); await p.waitForTimeout(300); await p.screenshot({ path: 'encuadre-g1.png' }); const b = await cam(); ok('encuadra la sala', b[2] < a[2], [a, b]); await p.keyboard.press('Escape'); await quieto(p); const c = await cam(); ok('vuelve la vista anterior', a.every((v, i) => Math.abs(v - c[i]) < .2), [a, c]);
  ok('sin errores', !p.err.length, p.err);
};
