import { grande, foto } from '../comun/capturas.mjs';
export default async ({ abrir, ok, quieto }) => {
  const l = await abrir('?vista=lista', 1440, 900, grande()); await foto(l, '03-agenda'); await l.context().close();
  const m = await abrir('?sala=riviera', 390, 844, grande({ movil: true })); await foto(m, '04a-riviera-puerta'); await m.tap('[data-foco=cartel]'); await quieto(m); await foto(m, '04b-riviera-papel'); await m.locator('.papel li button').first().tap(); await quieto(m); await foto(m, '04c-riviera-ficha'); await m.context().close();
  const p = await abrir('?sala=riviera&dentro=1', 1440, 900, grande()); await p.evaluate(() => desvelo.ir({ concierto: desvelo.datos.porSala.get('riviera').find((c) => c.noche >= desvelo.hoy().noche).id })); await quieto(p); await p.locator('.vuelta').scrollIntoViewIfNeeded(); await p.locator('#probar-salida').fill('01:00'); await quieto(p); await foto(p, '05-riviera-simulador');
  ok('sin errores', !p.err.length, p.err);
};
