import { grande, foto } from '../comun/capturas.mjs';
export default async ({ abrir, ok, quieto }) => {
  const p = await abrir('?sala=sol&dentro=1', 1200, 750, grande());
  for (const [s, k, n] of [['sol', /Balcón/, '11-el-sol-balcon'], ['siroco', /Cabina/, '12-siroco-cabina'], ['clamores', /Mesas/, '13-clamores-mesas'], ['moby', /Barra/, '14-moby-dick-barra'], ['riviera', /Palmera/, '15-riviera-palmera']]) { await p.evaluate((s) => desvelo.ir({ sala: s, dentro: true, zona: null, mirada: null }), s); await quieto(p); await p.locator('.zonas button').filter({ hasText: k }).click(); await quieto(p); await foto(p, n); }
  ok('sin errores', !p.err.length, p.err);
};
