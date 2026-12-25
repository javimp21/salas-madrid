export default async ({ abrir, ok, quieto }) => { const p = await abrir('', 1280, 760);
  await p.click('#b-metro'); await quieto(p); await p.screenshot({ path: 'metro-y-plano-d3.png' }); await p.click('#m-3d'); await quieto(p); await p.screenshot({ path: 'metro-y-plano-d4.png' }); await p.click('#m-3d'); await quieto(p); await p.click('#b-metro');
  ok('sin errores', p.err.length === 0, p.err);
};
