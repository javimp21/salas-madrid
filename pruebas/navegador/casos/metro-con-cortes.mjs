// Metro nocturno con cortes reales y peso transferido
export default async ({ abrir, ok, quieto }) => {
  const p = await abrir('', 1280, 800, { real: true, reloj: '2026-12-26T23:30:00Z' }); await p.click('#b-metro'); await quieto(p); await p.screenshot({ path: 'metro-con-cortes-q9.png' });
  await p.getByRole('button', { name: 'Leyenda' }).click(); await p.waitForTimeout(200); await p.screenshot({ path: 'metro-con-cortes-q10.png' }); const t = await p.locator('#emergentes, dialog[open]').first().innerText(); ok('leyenda del Metro', /confirmado/i.test(t) && /[Mm]etro/.test(t), t); ok('sin errores', !p.err.length, p.err);
};
