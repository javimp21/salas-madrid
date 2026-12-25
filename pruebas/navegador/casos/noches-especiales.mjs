// Nochevieja: Metro cambia el horario y no se promete ningún tren, ni en la lista, ni en la ficha, ni en el mapa
export default async ({ abrir, ok, quieto }) => {
  const p = await abrir('?vista=lista', 390, 844, { real: true, movil: true, reloj: '2026-12-31T18:00:00Z' });
  const id = await p.evaluate(() => desvelo.datos.conciertos.find((c) => c.noche === '2026-12-31')?.id); ok('hay un concierto en Nochevieja', !!id, id);
  const fila = await p.locator('.lista, main').first().innerText(); ok('la lista no da una hora de metro', !/Metro hasta|Sal antes/.test(fila.split('viernes')[0]), fila.slice(0, 400));
  await p.goto((process.env.DESVELO || 'http://127.0.0.1:4173/') + '?concierto=' + encodeURIComponent(id)); await quieto(p);
  const v = await p.locator('.vuelta').innerText(); ok('la ficha dice que no está confirmada', /Vuelta sin confirmar/.test(v) && !/Sal antes|Te sobran/.test(v), v);
  ok('y explica por qué, con enlace', /Nochevieja cambia el horario/.test(v) && await p.locator('.vuelta a[href*="crtm.es"]').count() > 0, v);
  await p.locator('.vuelta').scrollIntoViewIfNeeded(); await p.screenshot({ path: 'noches-especiales.png' });
  ok('sin errores', !p.err.length, p.err);
};
