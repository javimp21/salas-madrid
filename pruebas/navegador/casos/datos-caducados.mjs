// Dato viejo y red caducada
export default async ({ abrir, ok, quieto }) => {
  let p = await abrir('?vista=lista', 1200, 760, { real: true, reloj: '2026-12-29T19:00:00Z' }); await p.locator('.fila h3 button').first().click(); await quieto(p);
  ok('más de 48 h: Revisar en la lista', /Revisar/.test(await p.locator('#lista').innerText())); const t = await p.locator('#panel').innerText(); ok('la ficha avisa', /[Rr]evisar|comprueba|antig|horas/.test(t), t.slice(0, 700)); await p.screenshot({ path: 'datos-caducados-e2a.png' }); await p.context().close();
  p = await abrir('?vista=lista', 1200, 760, { real: true, reloj: '2027-01-29T19:00:00Z' }); const v = await p.locator('#lista').innerText(); ok('red caducada: no calcula', /Vuelta sin confirmar/.test(v) && !/Sal antes de/.test(v), v.slice(0, 400)); await p.locator('.fila h3 button').first().click(); await quieto(p); const u = await p.locator('.vuelta').innerText(); ok('explica que la red ha caducado', /caducad/.test(u), u); 
  ok('sin errores', !p.err.length, p.err);
};
