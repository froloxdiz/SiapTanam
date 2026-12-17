import { useCallback, useEffect, useState } from "react";
import { listPlots } from "./api.js";
import { I18nProvider, useI18n } from "./i18n.jsx";
import CropMatch from "./components/CropMatch.jsx";
import PhotoFlow from "./components/PhotoFlow.jsx";
import PlotDashboard from "./components/PlotDashboard.jsx";
import PlotForm from "./components/PlotForm.jsx";
import PlotList from "./components/PlotList.jsx";
import Recommendation, { RecommendationEmpty } from "./components/Recommendation.jsx";
import SoilAnalysis from "./components/SoilAnalysis.jsx";
import Warnings from "./components/Warnings.jsx";
import Landing from "./components/Landing.jsx";
import { BarsIcon, BulbIcon, LangToggle, ScreenHeader, SproutIcon } from "./components/ui.jsx";

// Tiny hash router: #/ (list), #/new, #/plots/<id>, #/plots/<id>/photo, #/plots/<id>/analysis (4a),
// #/plots/<id>/suitability (4b), #/plots/<id>/recommendation (5a), #/plots/<id>/warnings (5b), #/advice
function useRoute() {
  const read = () => window.location.hash.replace(/^#/, "") || "/";
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const on = () => setRoute(read());
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return [route, (to) => { window.location.hash = to; }];
}

function loadCurrent() {
  try { return localStorage.getItem("siap.currentPlot"); } catch { return null; }
}

function Shell() {
  const { t, errorText } = useI18n();
  const [route, go] = useRoute();
  const [plots, setPlots] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [currentId, setCurrentId] = useState(loadCurrent);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let seen = true;
    try { seen = localStorage.getItem("siap.welcomeSeen") === "1"; } catch { /* ignore */ }
    if (!seen && (window.location.hash.replace(/^#/, "") || "/") === "/") {
      try { localStorage.setItem("siap.welcomeSeen", "1"); } catch { /* ignore */ }
      window.location.hash = "/welcome";
    }
  }, []);

  const load = useCallback(() => {
    setError("");
    listPlots().then(setPlots).catch((e) => setError(errorText(e))).finally(() => setLoading(false));
  }, [errorText]);
  useEffect(load, []); // eslint-disable-line react-hooks/exhaustive-deps

  const remember = (id) => {
    setCurrentId(id);
    try { localStorage.setItem("siap.currentPlot", id); } catch { /* ignore */ }
  };

  const plotRoute = route.match(/^\/plots\/([^/]+)(?:\/(photo|analysis|suitability|recommendation|warnings))?$/);
  const routeId = plotRoute?.[1];
  const sub = plotRoute?.[2]; // undefined for the plain dashboard
  useEffect(() => { if (routeId) remember(routeId); }, [routeId]);

  // The bottom bar's Photo and Data tabs act on the plot you opened last, or the newest plot.
  const current = plots.find((p) => p.id === (routeId ?? currentId)) ?? plots[0] ?? null;
  const tab = route === "/advice" || ["suitability", "recommendation", "warnings", "analysis"].includes(sub) ? "advice"
    : plotRoute && sub !== "photo" ? "data" : "plots";

  const tabs = [
    { id: "plots", label: t("nav.plots"), Icon: SproutIcon, to: "/" },
    { id: "data", label: t("nav.data"), Icon: BarsIcon, to: current ? `/plots/${current.id}` : "/" },
    { id: "advice", label: t("nav.advice"), Icon: BulbIcon, to: current ? `/plots/${current.id}/analysis` : "/advice" },
  ];

  const refreshAll = () => { load(); setRefreshKey((k) => k + 1); };

  const id = routeId;
  let screen;
  if (route === "/welcome") {
    screen = <Landing onStart={() => go("/")} onRegister={() => go("/new")} />;
  } else if (route === "/new") {
    screen = <PlotForm onCreated={(p) => { refreshAll(); go(`/plots/${p.id}`); }} onCancel={() => go("/")} />;
  } else if (sub === "photo") {
    const plot = plots.find((p) => p.id === id);
    screen = loading ? <div className="px-4 pt-16"><div className="h-40 animate-pulse rounded-2xl bg-white" /></div> : <PhotoFlow plot={plot} onDone={refreshAll} onViewData={() => go(`/plots/${id}`)} onBackToPlots={() => go("/")} onRegister={() => go("/new")} />;
  } else if (sub === "analysis") {
    screen = <SoilAnalysis key={id} plotId={id} onBack={() => go(`/plots/${id}`)} onNext={() => go(`/plots/${id}/suitability`)} onAddPhoto={() => go(`/plots/${id}/photo`)} onPhotosChanged={load} />;
  } else if (sub === "suitability") {
    screen = <CropMatch key={id} plotId={id} onBack={() => go(`/plots/${id}/analysis`)} onNext={() => go(`/plots/${id}/recommendation`)} onStart={() => go(`/plots/${id}/analysis`)} />;
  } else if (sub === "recommendation") {
    screen = <Recommendation key={id} plotId={id} onBack={() => go(`/plots/${id}/suitability`)} onNext={() => go(`/plots/${id}/warnings`)} onStart={() => go(`/plots/${id}/analysis`)} onPlots={() => go("/")} />;
  } else if (sub === "warnings") {
    screen = <Warnings key={id} plotId={id} onBack={() => go(`/plots/${id}/recommendation`)} onHome={() => go("/")} onStart={() => go(`/plots/${id}/analysis`)} onPlots={() => go("/")} />;
  } else if (plotRoute) {
    screen = <PlotDashboard plotId={id} refreshKey={refreshKey} onBack={() => go("/")} onAddPhoto={() => go(`/plots/${id}/photo`)} onAdvice={() => go(`/plots/${id}/analysis`)} onPhotosChanged={load} />;
  } else if (route === "/advice") {
    screen = (
      <div>
        <ScreenHeader title={t("rec.title")} />
        <div className="px-4"><RecommendationEmpty plot={null} onPlots={() => go("/")} /></div>
      </div>
    );
  } else {
    screen = <PlotList plots={plots} loading={loading} error={error} onRegister={() => go("/new")} onView={(pid) => go(`/plots/${pid}`)} onAddPhoto={(pid) => go(`/plots/${pid}/photo`)} onRetry={load} />;
  }

  return (
    <div className="relative mx-auto min-h-screen max-w-md pb-20">
      <div className="absolute right-4 top-4 z-10"><LangToggle /></div>
      {screen}
      <nav aria-label="Navigasi" className="fixed bottom-0 left-1/2 z-20 grid w-full max-w-md -translate-x-1/2 grid-cols-3 border-t border-line bg-white/95 backdrop-blur">
        {tabs.map(({ id, label, Icon, to }) => (
          <button key={id} type="button" onClick={() => go(to)} aria-current={tab === id ? "page" : undefined} className={`flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold ${tab === id ? "text-brand" : "text-muted"}`}>
            <span className={`rounded-full px-4 py-1 ${tab === id ? "bg-brand-soft" : ""}`}><Icon className="h-5 w-5" /></span>
            {label}
          </button>
        ))}
      </nav>
    </div>
  );
}

export default function App() {
  return (
    <I18nProvider>
      <Shell />
    </I18nProvider>
  );
}
