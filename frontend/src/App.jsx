import { useCallback, useEffect, useState } from "react";
import { listPlots } from "./api.js";
import { I18nProvider, useI18n } from "./i18n.jsx";
import DaftarkanLahan from "./screens/DaftarkanLahan.jsx";
import DataLahan from "./screens/DataLahan.jsx";
import FotoTanah from "./screens/FotoTanah.jsx";
import HasilAnalisisFoto from "./screens/HasilAnalisisFoto.jsx";
import KecocokanTanaman from "./screens/KecocokanTanaman.jsx";
import LahanSaya from "./screens/LahanSaya.jsx";
import LahanTersimpan from "./screens/LahanTersimpan.jsx";
import Peringatan from "./screens/Peringatan.jsx";
import PilihLahan from "./screens/PilihLahan.jsx";
import RekomendasiTanam from "./screens/RekomendasiTanam.jsx";
import Landing from "./screens/Landing.jsx";
import BottomNav from "./ui/BottomNav.jsx";
import TopNav from "./ui/TopNav.jsx";
import ErrorBoundary from "./ui/ErrorBoundary.jsx";
import { Loading } from "./ui/Feedback.jsx";

// Hash routes, numbered as the screens of the Stitch design:
//   #/welcome                    landing page (shown once on the first visit)
//   #/                           1  Lahan Saya
//   #/new                        2  Daftarkan lahan
//   #/plots/<id>/saved           3  Lahan sudah tersimpan
//   #/plots/<id>/photo           4-6 Foto tanah, Periksa foto, Foto tersimpan
//   #/data                       7  Pilih lahan (Data lahan)
//   #/plots/<id>                 8  Data lahan
//   #/plots/<id>/analysis        9  Hasil analisis foto
//   #/advice                     10 Pilih lahan (Saran)
//   #/plots/<id>/suitability     11 Kecocokan tanaman
//   #/plots/<id>/recommendation  12 Rekomendasi tanam
//   #/plots/<id>/warnings        13 Peringatan
const readRoute = () => window.location.hash.replace(/^#/, "") || "/";

function useRoute() {
  const [route, setRoute] = useState(readRoute);
  useEffect(() => {
    const on = () => { setRoute(readRoute()); window.scrollTo(0, 0); };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return [route, (to) => { window.location.hash = to; }];
}

const PLOT_ROUTE = /^\/plots\/([^/]+)(?:\/(saved|photo|analysis|suitability|recommendation|warnings))?$/;
const ADVICE_SUBS = ["suitability", "recommendation", "warnings"];

function tabFor(route, sub, isPlot) {
  if (route === "/data" || (isPlot && (!sub || sub === "analysis"))) return "data";
  if (route === "/advice" || ADVICE_SUBS.includes(sub)) return "advice";
  return "plots";
}

function Shell() {
  const { errorText } = useI18n();
  const [route, go] = useRoute();
  const [plots, setPlots] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // First visit: show the landing page once.
  useEffect(() => {
    let seen = true;
    try { seen = localStorage.getItem("siap.welcomeSeen") === "1"; } catch { /* ignore */ }
    if (!seen && readRoute() === "/") {
      try { localStorage.setItem("siap.welcomeSeen", "1"); } catch { /* ignore */ }
      go("/welcome");
    }
    try { localStorage.removeItem("siap.currentPlot"); } catch { /* old key, no longer used */ }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const load = useCallback(() => {
    setError("");
    listPlots().then(setPlots).catch((e) => setError(errorText(e))).finally(() => setLoading(false));
  }, [errorText]);
  // The list screens show photo counts and each plot's newest reading and recommendation, so reload the plots
  // whenever one of them opens. Earlier data stays on screen while the reload runs.
  const isList = route === "/" || route === "/data" || route === "/advice";
  useEffect(() => { if (isList || loading) load(); }, [route]); // eslint-disable-line react-hooks/exhaustive-deps

  const m = route.match(PLOT_ROUTE);
  const id = m?.[1];
  const sub = m?.[2];

  if (route === "/welcome") {
    return <Landing plots={plots} onOpenApp={() => go("/")} onRegister={() => go("/new")} />;
  }

  let screen;
  if (route === "/new") {
    screen = <DaftarkanLahan onCreated={(p) => { load(); go(`/plots/${p.id}/saved`); }} onCancel={() => go("/")} />;
  } else if (sub === "saved") {
    screen = <LahanTersimpan plotId={id} onAddPhoto={() => go(`/plots/${id}/photo`)} onViewData={() => go(`/plots/${id}`)} onBack={() => go("/")} />;
  } else if (sub === "photo") {
    const plot = plots.find((p) => p.id === id);
    screen = loading ? <div className="p-gutter-md"><Loading count={1} height="h-48" /></div>
      : <FotoTanah plot={plot} onDone={load} onBack={() => go("/")} onViewData={() => go(`/plots/${id}`)} onRegister={() => go("/new")} />;
  } else if (sub === "analysis") {
    screen = <HasilAnalisisFoto key={id} plotId={id} onBack={() => go(`/plots/${id}`)} onNext={() => go(`/plots/${id}/suitability`)} onAddPhoto={() => go(`/plots/${id}/photo`)} onPhotosChanged={load} />;
  } else if (sub === "suitability") {
    screen = <KecocokanTanaman key={id} plotId={id} onBack={() => go("/advice")} onNext={() => go(`/plots/${id}/recommendation`)} onWarnings={() => go(`/plots/${id}/warnings`)} onStart={() => go(`/plots/${id}/analysis`)} />;
  } else if (sub === "recommendation") {
    screen = <RekomendasiTanam key={id} plotId={id} onBack={() => go(`/plots/${id}/suitability`)} onNext={() => go(`/plots/${id}/warnings`)} onStart={() => go(`/plots/${id}/analysis`)} />;
  } else if (sub === "warnings") {
    screen = <Peringatan key={id} plotId={id} onBack={() => go(`/plots/${id}/recommendation`)} onHome={() => go("/")} onStart={() => go(`/plots/${id}/analysis`)} />;
  } else if (m) {
    screen = <DataLahan key={id} plotId={id} onBack={() => go("/data")} onAddPhoto={() => go(`/plots/${id}/photo`)} onAnalysis={() => go(`/plots/${id}/analysis`)} onPhotosChanged={load} onPlotDeleted={() => { load(); go("/"); }} />;
  } else if (route === "/data" || route === "/advice") {
    const mode = route === "/data" ? "data" : "advice";
    screen = (
      <PilihLahan
        key={mode}
        mode={mode}
        plots={plots}
        loading={loading}
        error={error}
        onRetry={load}
        onRegister={() => go("/new")}
        onHome={() => go("/welcome")}
        onOpen={(pid) => go(mode === "data" ? `/plots/${pid}` : `/plots/${pid}/suitability`)}
      />
    );
  } else {
    screen = (
      <LahanSaya
        plots={plots}
        loading={loading}
        error={error}
        onRegister={() => go("/new")}
        onHome={() => go("/welcome")}
        onView={(pid) => go(`/plots/${pid}`)}
        onAddPhoto={(pid) => go(`/plots/${pid}/photo`)}
        onRetry={load}
      />
    );
  }

  return (
    <div className="min-h-screen">
      <TopNav active={tabFor(route, sub, !!m)} go={go} onHome={() => go("/welcome")} onRegister={() => go("/new")} />
      {/* Phones: one column with the bottom menu. Desktop (lg): a wide page under the top bar, as on the landing page. */}
      <div className="relative mx-auto min-h-screen max-w-md pb-16 lg:max-w-6xl lg:px-gutter-lg lg:pb-section">
        {/* A crash in one screen shows a message instead of a blank page; changing route resets it. */}
        <ErrorBoundary key={route} onHome={() => go("/")}>{screen}</ErrorBoundary>
      </div>
      <BottomNav active={tabFor(route, sub, !!m)} go={go} />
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
