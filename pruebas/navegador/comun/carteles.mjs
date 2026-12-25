export const hacer = async ({ abrir, ok, quieto }, ids) => {
  const p = await abrir('?sala=' + ids[0], 620, 760, { real: true, reloj: '2026-12-25T20:00:00Z' });
  for (const id of ids) {
    if (id !== ids[0]) { await p.evaluate((s) => desvelo.ir({ sala: s }), id); await quieto(p); }
    await p.click('[data-foco=cartel]'); await quieto(p); await p.screenshot({ path: `carteles-${id}.png` });
    const d = await p.evaluate(() => { const li = [...document.querySelectorAll('.papel li')], pa = document.querySelector('.papel'), pie = pa.querySelector('footer'), W = pa.offsetWidth; const caja = (e) => { let y = 0, n = e; while (n && n !== pa) { y += n.offsetTop; n = n.offsetParent; } return [y, y + e.offsetHeight]; }; return { n: li.length, corta: li.filter((l) => [...l.querySelectorAll('*')].some((e) => e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).overflow === 'hidden')).map((l) => l.innerText.slice(0, 60)), pisa: li.length && pie ? caja(li[li.length - 1])[1] > caja(pie)[0] + 2 : false, pag: pie?.innerText.replace(/\n/g, ' '), vacio: li.length ? null : pa.innerText.slice(0, 160), W }; });
    const esperado = await p.evaluate((s) => (desvelo.datos.porSala.get(s) || []).filter((c) => c.noche >= desvelo.hoy().noche).length, id);
    let vistos = d.n, pag = 1; for (; pag < 9; pag++) { const b = p.locator('.papel footer button').last(); if (!(await b.count()) || await b.isDisabled()) break; await b.click(); await p.waitForTimeout(60); const m = await p.locator('.papel li').count(); vistos += m; }
    ok(`${id}: ${d.n} en la hoja, ${vistos}/${esperado} en ${pag} hojas`, !d.pisa && (vistos === esperado || (!esperado && d.n === 1)) && (d.n > 0 || /agenda|fechas/i.test(d.vacio)), d); if (d.corta.length) console.log('   cortado', d.corta);
    await p.click('[data-foco=alejar]'); await quieto(p);
  }
  ok('sin errores', !p.err.length, p.err);
};
