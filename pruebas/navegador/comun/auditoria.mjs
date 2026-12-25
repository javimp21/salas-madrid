export const auditar = async ({ abrir, ok, quieto }, n, w, h, movil) => {
  const R = { real: true, reloj: '2026-12-26T19:00:00Z', movil };
  const mira = (p) => p.evaluate(() => {
    const vis = (e) => { const s = getComputedStyle(e); if (!e.offsetParent && s.position !== 'fixed') return false; if (s.visibility === 'hidden' || +s.opacity === 0) return false; const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return false; let q = e.parentElement; while (q && q !== document.body) { const c = getComputedStyle(q); if (/(auto|scroll|hidden)/.test(c.overflow + c.overflowX + c.overflowY)) { const b = q.getBoundingClientRect(); if (r.bottom <= b.top + 1 || r.top >= b.bottom - 1 || r.right <= b.left + 1 || r.left >= b.right - 1) return false; } if (+c.opacity === 0) return false; q = q.parentElement; } return true; };
    const pr = [...document.querySelectorAll('button,a,input,select')].filter((e) => vis(e) && !e.closest('.papel') && !e.closest('#pines') && !e.classList.contains('salto') && !e.closest('[inert]'));
    const nom = (e) => (e.getAttribute('aria-label') || e.innerText || e.id || e.className).replace(/\s+/g, ' ').slice(0, 22);
    const tapados = pr.filter((e) => { const r = e.getBoundingClientRect(), x = Math.min(innerWidth - 2, Math.max(1, r.left + r.width / 2)), y = r.top + r.height / 2; if (y < 0 || y > innerHeight || r.left + r.width / 2 > innerWidth || r.left + r.width / 2 < 0) return false; const t = document.elementFromPoint(x, y); return t && !(e === t || e.contains(t) || t.contains(e) || t.closest('label')?.contains(e)); }).map((e) => { const r = e.getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return `${nom(e)} ← ${t.className || t.id || t.tagName}`; });
    const pinesMal = [...document.querySelectorAll('.pin:not([hidden])')].filter((e) => { if (e.closest('[inert]') || document.body.dataset.vista !== 'mapa') return false; const r = e.getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return t && !e.contains(t) && !t.closest('#panel') && !t.closest('#pines'); }).map((e) => 'pin ' + e.innerText.slice(0, 20)); tapados.push(...pinesMal);
    const pocos = pr.filter((e) => { const r = e.getBoundingClientRect(); return matchMedia('(pointer:coarse)').matches && e.tagName === 'BUTTON' && (r.height < 32 || r.width < 32) && !e.matches('.fila h3 button'); }).map((e) => `${nom(e)} ${Math.round(e.getBoundingClientRect().width)}×${Math.round(e.getBoundingClientRect().height)}`);
    const corta = [...document.querySelectorAll('button span, h1, h2, h3')].filter((e) => vis(e) && !e.closest('.papel') && e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).display !== 'inline').map((e) => e.innerText.slice(0, 30));
    return { ancho: document.documentElement.scrollWidth > innerWidth ? document.documentElement.scrollWidth : 0, tapados, pocos: [...new Set(pocos)].slice(0, 8), corta: corta.slice(0, 5) };
  });
  const p = await abrir('', w, h, R); const paso = async (v) => { await p.screenshot({ path: `auditoria-${n}_${v}.png` }); const r = await mira(p); ok(`${n} ${v}`, !r.ancho && !r.tapados.length, r); if (r.pocos.length || r.corta.length) console.log('   nota', v, JSON.stringify([r.pocos, r.corta])); };
  await paso('mapa'); const c = await p.evaluate(() => desvelo.datos.porSala.get('riviera').find((x) => x.noche >= desvelo.hoy().noche).id);
  await p.evaluate(() => desvelo.verLista()); await quieto(p); await paso('lista');
  await p.evaluate((c) => desvelo.ir({ concierto: c }), c); await quieto(p); await paso('ficha');
  await p.evaluate((c) => desvelo.ir({ concierto: c, lista: false }), c); await quieto(p); await paso('ficha-mapa');
  await p.evaluate(() => desvelo.ir({ sala: 'riviera', lista: false, concierto: null })); await quieto(p); await paso('calle');
  await p.click('[data-foco=cartel]'); await quieto(p); await paso('cartel'); await p.click('[data-foco=alejar]'); await quieto(p);
  await p.click('[data-foco=entrar]'); await quieto(p); await paso('dentro');
  await p.evaluate(() => desvelo.ir({ sala: 'arena', dentro: true, zona: 'berro' })); await quieto(p); await paso('arena'); await p.click('[data-foco=plano]'); await quieto(p); await paso('plano');
  ok('sin errores', !p.err.length, p.err);
};
