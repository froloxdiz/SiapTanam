// One line of plot facts for screen headers: "Kebun Atas · 1.200 m² · 1.250 mdpl".
export function plotMeta(plot, num, t) {
  if (!plot) return "";
  return [
    plot.name,
    plot.area_m2 != null && `${num(plot.area_m2)} m²`,
    plot.elevation_mdpl != null && t("dash.elevValue", { n: num(plot.elevation_mdpl) }),
  ].filter(Boolean).join(" · ");
}

// Screens whose loader creates a row on the server call this, so React StrictMode (which mounts effects twice
// in development) shares one in-flight request instead of creating two rows.
const inflight = new Map();
export function shared(key, fn) {
  if (!inflight.has(key)) {
    const p = fn();
    inflight.set(key, p);
    // Forget it as soon as it settles: both StrictMode effects run before that, and later visits must reload.
    p.finally(() => inflight.delete(key));
  }
  return inflight.get(key);
}
