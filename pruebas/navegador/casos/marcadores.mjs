export default async ({ abrir, ok, quieto }) => {
  // Ciudad → pin → calle; grupo → lista; arrastrar desde un pin; volver
  const p = await abrir('', 1280, 760); const cam = () => p.evaluate(() => { const c = desvelo.mapa.camara; return [c.x, c.y, c.dist, c.rumbo, c.incl].map((x) => +x.toFixed(2)); });
  const pin = p.locator('.pin').filter({ hasText: 'La Riviera' }).first(); const q = await pin.boundingBox(); const a = await cam();
  await p.mouse.move(q.x + q.width / 2, q.y + q.height / 2); await p.mouse.down(); await p.mouse.move(q.x + 180, q.y + 60, { steps: 3 }); await p.mouse.up(); await quieto(p); const b = await cam(); ok('arrastrar desde un pin no abre la sala', await p.evaluate(() => document.body.dataset.vista) === 'mapa' && !/sala=/.test(p.url()), p.url()); ok('…y mueve el mapa', Math.hypot(a[0] - b[0], a[1] - b[1]) > 40, [a, b]);
  await p.screenshot({ path: 'marcadores-d0.png' }); await p.evaluate(() => 0); await pin.click(); await quieto(p); ok('pin individual viaja a la entrada', await p.evaluate(() => document.body.dataset.vista) === 'calle' && /sala=riviera/.test(p.url()), p.url()); await p.screenshot({ path: 'marcadores-d1.png' });
  await p.click('[data-foco=mapa]'); await quieto(p); const c = await cam(); ok('volver recupera la cámara del mapa', b.every((v, i) => Math.abs(v - c[i]) < .05), [b, c]);
  const g = p.locator('.pin').filter({ hasText: /\+\d/ }).first(); if (await g.count()) { const n = +(await g.innerText()).match(/\+(\d+)/)[1]; await g.click(); await quieto(p); await p.screenshot({ path: 'marcadores-d2.png' }); const l = await p.locator('#panel button').allInnerTexts(); ok('el grupo lista sus salas', await p.locator('#panel').isVisible() && l.length > n, [n, l]); await p.keyboard.press('Escape'); await quieto(p); }
  ok('sin errores', p.err.length === 0, p.err);
};
