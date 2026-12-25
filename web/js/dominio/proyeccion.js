// ETRS89 / UTM 30N con el mismo origen local que la preparación de datos (Puerta del Sol).
const E0 = 440300, N0 = 4474260, R = Math.PI / 180;
export function a_local(lon, lat) {
  const a = 6378137, f = 1 / 298.257222101, k0 = .9996, n = f / (2 - f), A = a / (1 + n) * (1 + n * n / 4 + n ** 4 / 64);
  const al = [n / 2 - 2 * n * n / 3 + 5 * n ** 3 / 16, 13 * n * n / 48 - 3 * n ** 3 / 5, 61 * n ** 3 / 240];
  const s = Math.sin(lat * R), q = 2 * Math.sqrt(n) / (1 + n), t = Math.sinh(Math.atanh(s) - q * Math.atanh(q * s)), l = (lon + 3) * R;
  const xi = Math.atan2(t, Math.cos(l)), et = Math.atanh(Math.sin(l) / Math.sqrt(1 + t * t));
  let e = et, x = xi;
  al.forEach((v, i) => { const j = 2 * (i + 1); e += v * Math.cos(j * xi) * Math.sinh(j * et); x += v * Math.sin(j * xi) * Math.cosh(j * et); });
  return [500000 + k0 * A * e - E0, k0 * A * x - N0];
}
