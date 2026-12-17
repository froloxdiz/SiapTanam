import { useEffect, useState } from "react";
import { createRecommendation, getLatestRecommendation, getLatestSuitability, getPlot } from "../api.js";
import { shared } from "./plotMeta.js";

// Loads the newest recommendation of a plot, building a new one when the crop suitability changed since the last one.
// Shared by screens 12 (Rekomendasi tanam) and 13 (Peringatan). load("lebat") rebuilds it with another rain assumption.
export function useRecommendation(plotId) {
  const [state, setState] = useState({ status: "loading" }); // loading | empty | ready | error

  const load = (rainfall) => {
    setState((s) => (rainfall && s.status === "ready" ? { ...s, busy: true, error: null } : { status: "loading" }));
    shared(`5-${plotId}-${rainfall ?? ""}`, async () => {
      try {
        const plot = await getPlot(plotId);
        const run = await getLatestSuitability(plotId).catch((e) => (e.code === "suitability_not_found" ? null : Promise.reject(e)));
        if (!run) return { status: "empty", plot };
        let rec = await getLatestRecommendation(plotId).catch((e) => (e.code === "recommendation_not_found" ? null : Promise.reject(e)));
        if (rainfall || !rec || rec.suitability_run_id !== run.id) rec = await createRecommendation(plotId, rainfall ? { rainfall } : {});
        return { status: "ready", plot, rec };
      } catch (error) {
        return { error };
      }
    }).then((next) => setState((s) => (next.error ? (s.status === "ready" ? { ...s, busy: false, error: next.error } : { status: "error", error: next.error }) : next)));
  };
  useEffect(() => { load(); }, [plotId]); // eslint-disable-line react-hooks/exhaustive-deps
  return [state, load];
}

// "2026-12-14" -> { n: 2, month: "Desember" } (or "Des" with short = true), for "Minggu ke-2 Desember".
export function weekOfMonth(iso, locale, short = false) {
  const d = new Date(`${iso}T00:00:00`);
  return { n: Math.floor((d.getDate() - 1) / 7) + 1, month: d.toLocaleDateString(locale, { month: short ? "short" : "long" }) };
}
