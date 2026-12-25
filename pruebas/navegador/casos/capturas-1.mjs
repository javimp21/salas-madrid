import { grande, foto } from '../comun/capturas.mjs';
export default async ({ abrir, ok, quieto }) => {
  const p = await abrir('', 1440, 900, grande({ reloj: '2026-12-26T11:00:00Z' })); await foto(p, '01-madrid-atardecer');
  await p.click('#b-metro'); await p.evaluate(() => { desvelo.ponerHora(24 * 60 + 30); desvelo.mapa.camara.poner({ x: 700, y: 700, dist: 6200, rumbo: 0, incl: 34 }); desvelo.mapa.redibujar(); }); await quieto(p); await foto(p, '02-metro-de-noche');
  ok('sin errores', !p.err.length, p.err);
};
