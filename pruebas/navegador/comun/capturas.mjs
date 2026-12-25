// Capturas de capturas/ con la agenda fija: los mismos momentos que las láminas del encargo.
export const R = { real: true, reloj: '2026-12-26T20:10:00Z' };
export const grande = (o = {}) => ({ ...R, ...o, ctx: { deviceScaleFactor: 2, ...(o.ctx || {}) } });
export const foto = (p, n) => p.screenshot({ path: `../${n}.jpg`, type: 'jpeg', quality: 86 });
