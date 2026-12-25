import { grande, foto } from '../comun/capturas.mjs';
export default async ({ abrir, ok, quieto }) => {
  const p = await abrir('?sala=arena&dentro=1&zona=berro', 1440, 900, grande()); await foto(p, '06-arena-lateral');
  for (const [z, n] of [[/Pista/, '07-arena-pista'], [/Goya/, '08-arena-goya'], [/Escenario/, '09-arena-escenario']]) { await p.locator('.zonas button').filter({ hasText: z }).click(); await quieto(p); await foto(p, n); }
  await p.click('[data-foco=plano]'); await quieto(p); await foto(p, '10-arena-plano'); ok('sin errores', !p.err.length, p.err);
};
