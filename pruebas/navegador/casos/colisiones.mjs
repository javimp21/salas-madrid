export default async ({ abrir, ok }) => {
  // Colisiones de los diez interiores sin dibujarlos
  const p = await abrir('?vista=lista', 800, 500);
  const r = await p.evaluate(async () => {
    const I = await import('/js/escena/interiores.js'), A = await import('/js/escena/arena.js'), { Nave } = await import('/js/escena/nave.js'); const sale = {}; const nada = () => {};
    for (const s of desvelo.datos.salas.values()) { if (!['sol', 'clamores', 'palma', 'libertad', 'funhouse', 'honky', 'siroco', 'moby', 'riviera'].includes(s.id)) continue;
      const e = await I.construir(s, nada), n = new Nave(e); let pasos = 0, malos = [], caidas = [], quietos = []; const fuera = (q) => { for (const o of n.obst) { if (o.z0 > q.z + 1.6 || o.z1 < q.z + .3) continue; const dx = q.x - o.x, dy = q.y - o.y; if (o.r) { if (Math.hypot(dx, dy) < o.r - .01) return true; } else { const a = dx * o.c + dy * o.s, b = -dx * o.s + dy * o.c; if (Math.abs(a) < (o.w ?? o.hx * 2) / 2 - .01 && Math.abs(b) < (o.d ?? o.hy * 2) / 2 - .01) return true; } } return false; };
      const visto = new Set();
      for (const q0 of e.puntos) { const z = q0.z ?? n.suelo(q0.x, q0.y, 1) ?? 0; if (n.libre(q0.x, q0.y, z) === null) quietos.push(q0.id);
        for (let a = 0; a < 16; a++) { let q = { x: q0.x, y: q0.y, z }; for (let i = 0; i < 220; i++) { const an = a * .3927 + Math.sin(i * .13) * .7, t = n.mover(q, Math.sin(an) * .12, Math.cos(an) * .12); if (!t) break; pasos++; if (t.z < q.z - .45) caidas.push([q0.id, q.z, t.z]); q = t; visto.add(`${Math.round(q.x)},${Math.round(q.y)}`); if (fuera(q)) { malos.push([q0.id, +q.x.toFixed(1), +q.y.toFixed(1)]); break; } } } }
      sale[s.id] = { pasos, malos: malos.length, caidas: caidas.slice(0, 2), quietos, celdas: visto.size, o: Object.keys(n.obst[0]).join(), ej: malos.slice(0, 2) }; } return sale; });
  for (const [k, v] of Object.entries(r)) ok(`${k}: ${v.pasos} pasos, ${v.celdas} m² pisados`, v.pasos > 800 && !v.malos && !v.caidas.length && !v.quietos.length, v); ok('sin errores', !p.err.length, p.err);
};
