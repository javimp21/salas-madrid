// Preferencias en este navegador. Sin cuenta y sin enviar nada fuera.
const P = 'desvelo:';
export function leer(k, defecto) { try { const v = JSON.parse(localStorage.getItem(P + k)); return v ?? defecto; } catch { return defecto; } }
export function escribir(k, v) { try { localStorage.setItem(P + k, JSON.stringify(v)); return true; } catch { return false; } }
const limpio = (l) => (Array.isArray(l) ? l.filter((x) => typeof x === 'string' && x.length < 200) : []);
export const favoritos = new Set(limpio(leer('favoritos', [])));
export function alternar(id) { favoritos.has(id) ? favoritos.delete(id) : favoritos.add(id); escribir('favoritos', [...favoritos]); return favoritos.has(id); }
