import { useState } from "react";
import { useI18n } from "../i18n.jsx";
import { PHOTOS } from "../lib/photos.js";
import { buttonClass } from "../ui/Button.jsx";
import Icon from "../ui/Icon.jsx";
import LangToggle from "../ui/LangToggle.jsx";

// Landing page, a port of design-reference/.../siap_tanam_landing_page. Full width, outside the mobile app shell.
// The preview numbers (Kebun Atas, 86/100 ...) are fixed example text, as in the design.

function scrollTo(id) {
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
}

function MiniStat({ label, value, accent = false, className = "" }) {
  return (
    <div className={`rounded-md bg-surface-container-low p-gutter-md ${className}`}>
      <p className="font-label text-label-sm text-on-surface-variant">{label}</p>
      <p className={`whitespace-nowrap font-mono text-mono-md tabular-nums ${accent ? "text-primary" : "text-on-surface"}`}>{value}</p>
    </div>
  );
}

function StepCard({ n, icon, iconTone = "secondary", title, body, className = "", children }) {
  const { t } = useI18n();
  const tone = iconTone === "tertiary" ? "bg-tertiary-container text-on-tertiary-container" : "bg-secondary-container text-on-secondary-container";
  return (
    <article className={`flex h-full flex-col justify-between gap-gutter-lg rounded-xl border border-outline-variant bg-surface-container-lowest p-gutter-lg ${className}`}>
      <div className="flex flex-col gap-gutter-sm">
        <div className="flex items-center justify-between gap-gutter-sm">
          <span className={`inline-flex h-10 w-10 items-center justify-center rounded-md ${tone}`}><Icon name={icon} className="text-[22px]" /></span>
          <span className="font-label text-label-md text-on-surface-variant">{t("land.step", { n })}</span>
        </div>
        <h3 className="font-sans text-headline-sm text-on-surface">{title}</h3>
        <p className="font-body text-body-md text-on-surface-variant text-pretty">{body}</p>
      </div>
      {children}
    </article>
  );
}

function SectionTitle({ kicker, title, children }) {
  return (
    <div className="flex flex-col justify-between gap-gutter-md md:flex-row md:items-end">
      <div className="flex max-w-xl flex-col gap-gutter-sm">
        <span className="font-label text-label-md text-primary">{kicker}</span>
        <h2 className="font-display text-display-md-mobile text-on-surface text-balance md:text-display-md">{title}</h2>
      </div>
      {children}
    </div>
  );
}

function PreviewPanelHead({ title, sub, children }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-gutter-md border-b border-outline-variant pb-gutter-md">
      <div>
        <h3 className="font-sans text-headline-md text-on-surface">{title}</h3>
        <p className="font-body text-body-sm text-on-surface-variant">{sub}</p>
      </div>
      {children}
    </div>
  );
}

function SensorPreview() {
  const { t, num } = useI18n();
  const tiles = [
    ["water_drop", `${num(38)}%`, "metric.soil_moisture_pct", "land.pv.sensor.moistDesc"],
    ["thermostat", `${num(19.4, 1)} °C`, "metric.soil_temperature_c", "land.pv.sensor.tempDesc"],
    ["science", num(6.2, 1), "metric.soil_ph", "land.pv.sensor.phDesc"],
    ["sunny", `${num(18500)} lx`, "metric.light_lux", "land.pv.sensor.lightDesc"],
  ];
  return (
    <div className="flex flex-col gap-gutter-lg">
      <PreviewPanelHead title={t("land.pv.sensor.title")} sub={t("land.pv.sensor.sub")}>
        <span className="inline-flex items-center gap-gutter-xs rounded-full bg-secondary-container px-3.5 py-1.5 font-label text-label-md text-on-secondary-container">
          <span className="h-2 w-2 rounded-full bg-success" aria-hidden="true" />{t("land.pv.sensor.active")}
        </span>
      </PreviewPanelHead>
      <div className="grid grid-cols-1 gap-gutter-md sm:grid-cols-2 lg:grid-cols-4">
        {tiles.map(([icon, value, label, desc]) => (
          <div key={label} className="flex flex-col gap-gutter-xs rounded-lg bg-surface-container-low p-gutter-lg">
            <Icon name={icon} className="text-[24px] text-primary" />
            <p className="font-mono text-mono-lg text-on-surface tabular-nums">{value}</p>
            <p className="font-title text-title-md text-on-surface">{t(label)}</p>
            <p className="font-body text-body-sm text-on-surface-variant">{t(desc)}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

function MatchPreview() {
  const { t } = useI18n();
  const rows = [
    ["kubis", 86, "bg-primary text-on-primary"],
    ["wortel", 78, "bg-secondary-container text-on-secondary-container"],
    ["tomat", 64, "bg-surface-container-high text-on-surface"],
    ["cabai", 52, "bg-surface-container-high text-on-surface-variant"],
  ];
  return (
    <div className="flex flex-col gap-gutter-lg">
      <PreviewPanelHead title={t("land.pv.match.title")} sub={t("land.pv.match.sub")}>
        <span className="rounded-full bg-primary px-3.5 py-1.5 font-label text-label-md text-on-primary">{t("land.pv.match.pick")}</span>
      </PreviewPanelHead>
      <div className="grid grid-cols-1 gap-gutter-md md:grid-cols-2">
        {rows.map(([crop, score, pill], i) => (
          <div key={crop} className={`flex items-center justify-between gap-gutter-md rounded-lg bg-surface-container-low p-gutter-lg ${i === 0 ? "border border-primary" : ""}`}>
            <div>
              <p className="font-sans text-headline-sm text-on-surface">{i + 1}. {t(`crop.${crop}`)}</p>
              <p className="font-body text-body-sm text-on-surface-variant">{t(`land.pv.match.${i + 1}`)}</p>
            </div>
            <span className={`shrink-0 rounded-full px-3.5 py-1.5 font-mono text-mono-md tabular-nums ${pill}`}>{score}/100</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function WarnPreview() {
  const { t } = useI18n();
  const cards = [
    ["pupuk", "perhatian"], ["air", "perhatian"], ["lahan", "aman"],
  ];
  return (
    <div className="flex flex-col gap-gutter-lg">
      <div className="border-b border-outline-variant pb-gutter-md">
        <h3 className="font-sans text-headline-md text-on-surface">{t("land.pv.warn.title")}</h3>
        <p className="font-body text-body-sm text-on-surface-variant">{t("land.pv.warn.sub")}</p>
      </div>
      <div className="grid grid-cols-1 items-stretch gap-gutter-md md:grid-cols-3">
        {cards.map(([cat, status]) => {
          const ok = status === "aman";
          const tone = ok ? "bg-secondary-container text-on-secondary-container" : "bg-warning-container text-on-warning-container";
          return (
            <div key={cat} className={`flex h-full flex-col gap-gutter-sm rounded-lg p-gutter-lg ${tone}`}>
              <span className="font-label text-label-md">{t(`wr.${cat}`)} · {t(`wr.${status}`)}</span>
              <p className="font-body text-body-md">{t(`land.pv.warn.${cat}`)}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}

const PREVIEW_TABS = [
  { id: "sensor", Panel: SensorPreview },
  { id: "match", Panel: MatchPreview },
  { id: "warn", Panel: WarnPreview },
];

export default function Landing({ plots = [], onOpenApp, onRegister }) {
  const { t, num } = useI18n();
  const [tab, setTab] = useState("sensor");
  const places = [...new Set(plots.map((p) => p.village).filter(Boolean))].slice(0, 3);
  const plotsLine = plots.length === 0 ? t("land.noPlots")
    : places.length ? t("land.activePlotsIn", { n: plots.length, places: places.join(" & ") }) : t("land.activePlots", { n: plots.length });
  const Panel = PREVIEW_TABS.find((p) => p.id === tab).Panel;

  return (
    <div className="flex min-h-screen flex-col bg-surface">
      <header className="sticky top-0 z-30 border-b border-outline-variant bg-surface">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-gutter-lg px-gutter-lg py-gutter-md">
          <a href="#/" onClick={(e) => { e.preventDefault(); window.scrollTo({ top: 0, behavior: "smooth" }); }} className="flex items-center gap-gutter-sm rounded-full">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-primary text-on-primary"><Icon name="eco" className="text-[20px]" /></span>
            <span className="whitespace-nowrap font-display text-headline-sm text-on-surface">{t("app.name")}</span>
            <span className="hidden items-center rounded-full bg-secondary-container px-3 py-0.5 font-label text-label-md text-on-secondary-container sm:inline-flex">{t("app.village")}</span>
          </a>
          <nav aria-label={t("land.navLabel")} className="hidden items-center gap-gutter-xl md:flex">
            {[["alur-kerja", "land.nav.flow"], ["pratinjau-aplikasi", "land.nav.preview"], ["mulai-tanam", "land.nav.start"]].map(([id, key]) => (
              <a key={id} href={`#${id}`} onClick={(e) => { e.preventDefault(); scrollTo(id); }} className="font-label text-label-lg text-on-surface-variant transition-colors duration-[120ms] hover:text-primary">{t(key)}</a>
            ))}
          </nav>
          <div className="flex items-center gap-gutter-sm">
            <LangToggle />
            <span className="hidden sm:block"><button type="button" onClick={onRegister} className={buttonClass({ size: "sm" })}>{t("land.register")}</button></span>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero */}
        <section className="py-gutter-xl md:py-section">
          <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-gutter-xl px-gutter-lg lg:grid-cols-12">
            <div className="flex flex-col items-start gap-gutter-lg lg:col-span-6">
              <span role="status" className="inline-flex items-center gap-gutter-sm rounded-full bg-secondary-container px-3.5 py-1.5 font-label text-label-md text-on-secondary-container">
                <span className="h-2 w-2 rounded-full bg-success" aria-hidden="true" />{t("land.badge")}
              </span>
              <h1 className="font-display text-display-lg-mobile text-on-surface text-balance md:text-display-lg">{t("land.title")}</h1>
              <p className="max-w-prose font-body text-body-lg text-on-surface-variant text-pretty">{t("land.lead")}</p>
              <div className="flex flex-wrap items-center gap-gutter-md pt-gutter-xs">
                <button type="button" onClick={() => scrollTo("pratinjau-aplikasi")} className={buttonClass({ full: false })}>
                  <Icon name="sensors" className="text-[20px]" />{t("land.ctaSim")}
                </button>
                <button type="button" onClick={() => scrollTo("alur-kerja")} className={buttonClass({ variant: "secondary", full: false })}>{t("land.ctaFlow")}</button>
              </div>
              <div className="flex w-full flex-wrap items-center gap-gutter-lg border-t border-outline-variant pt-gutter-sm">
                <div className="flex items-center gap-gutter-sm">
                  <Icon name="yard" className="text-[20px] text-primary" />
                  <span className="font-body text-body-sm text-on-surface-variant">{plotsLine}</span>
                </div>
                <div className="flex items-center gap-gutter-sm">
                  <Icon name="schedule" className="text-[20px] text-primary" />
                  <span className="font-body text-body-sm text-on-surface-variant">{t("land.updates")}</span>
                </div>
              </div>
            </div>

            <div className="relative lg:col-span-6">
              <div className="overflow-hidden rounded-xl border border-outline-variant bg-surface-container-low shadow-md">
                <img src={PHOTOS.farmTerraces} alt={t("land.heroAlt")} className="h-80 w-full object-cover md:h-96" />
                <div className="flex flex-col gap-gutter-md border-t border-outline-variant bg-surface-container-lowest p-gutter-lg">
                  <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                    <div>
                      <p className="font-sans text-headline-sm text-on-surface">{t("land.ex.plot")}</p>
                      <p className="font-body text-body-sm text-on-surface-variant">{t("land.ex.plotMeta")}</p>
                    </div>
                    <span role="status" className="inline-flex items-center gap-gutter-xs rounded-full bg-primary px-3.5 py-1.5 font-mono text-mono-sm text-on-primary tabular-nums">{t("land.ex.score")}</span>
                  </div>
                  <div className="grid grid-cols-3 gap-gutter-sm">
                    <MiniStat label={t("land.ex.moist")} value={`${num(38)}%`} accent />
                    <MiniStat label={t("metric.soil_temperature_c")} value={`${num(19.4, 1)} °C`} />
                    <MiniStat label={t("metric.soil_ph")} value={num(6.2, 1)} />
                  </div>
                  <p className="font-body text-body-sm text-on-surface-variant">{t("land.ex.note")}</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Four steps, asymmetric bento grid */}
        <section id="alur-kerja" className="scroll-mt-20 border-y border-outline-variant bg-surface-container-low py-section">
          <div className="mx-auto flex max-w-6xl flex-col gap-gutter-xl px-gutter-lg">
            <SectionTitle kicker={t("land.flow.kicker")} title={t("land.flow.title")}>
              <p className="max-w-sm font-body text-body-md text-on-surface-variant text-pretty">{t("land.flow.body")}</p>
            </SectionTitle>
            <div className="grid grid-cols-1 items-stretch gap-gutter-lg lg:grid-cols-12">
              <StepCard n={1} icon="add_location_alt" title={t("land.s1.title")} body={t("land.s1.body")} className="lg:col-span-5">
                <div className="flex flex-col gap-gutter-sm rounded-md bg-surface-container-low p-gutter-md">
                  <div className="flex items-center justify-between gap-gutter-sm">
                    <span className="font-title text-title-md text-on-surface">{t("land.s1.exName")}</span>
                    <span className="rounded-full bg-warning-container px-2.5 py-0.5 font-label text-label-sm text-on-warning-container">{t("list.noPhoto")}</span>
                  </div>
                  <p className="font-body text-body-sm text-on-surface-variant">{t("land.s1.exMeta")}</p>
                </div>
              </StepCard>

              <article className="grid h-full grid-cols-1 items-center gap-gutter-lg rounded-xl border border-outline-variant bg-surface-container-lowest p-gutter-lg md:grid-cols-12 lg:col-span-7">
                <div className="flex flex-col gap-gutter-sm md:col-span-7">
                  <div className="flex items-center justify-between gap-gutter-sm">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-md bg-secondary-container text-on-secondary-container"><Icon name="photo_camera" className="text-[22px]" /></span>
                    <span className="font-label text-label-md text-on-surface-variant">{t("land.step", { n: 2 })}</span>
                  </div>
                  <h3 className="font-sans text-headline-sm text-on-surface">{t("land.s2.title")}</h3>
                  <p className="font-body text-body-md text-on-surface-variant text-pretty">{t("land.s2.body")}</p>
                  <div className="flex flex-wrap gap-gutter-sm pt-gutter-xs">
                    <span className="rounded-full bg-surface-container px-3 py-1 font-label text-label-md text-on-surface">{t("land.s2.type")}</span>
                    <span className="rounded-full bg-secondary-container px-3 py-1 font-label text-label-md text-on-secondary-container">{t("land.s2.conf")}</span>
                  </div>
                </div>
                <div className="md:col-span-5">
                  <img src={PHOTOS.soilCloseup} alt={t("land.s2.alt")} className="h-48 w-full rounded-md border border-outline-variant object-cover" />
                </div>
              </article>

              <StepCard n={3} icon="monitoring" title={t("land.s3.title")} body={t("land.s3.body")} className="lg:col-span-7">
                <div className="grid grid-cols-2 gap-gutter-sm sm:grid-cols-4">
                  <MiniStat label={t("metric.rainfall_mm")} value={`${num(12.4, 1)} mm`} />
                  <MiniStat label={t("metric.air_temperature_c")} value={`${num(21.6, 1)} °C`} />
                  <MiniStat label={t("metric.air_humidity_pct")} value={`${num(84)}%`} />
                  <MiniStat label={t("land.s3.light")} value={`${num(18500)} lx`} />
                </div>
              </StepCard>

              <StepCard n={4} icon="lightbulb_2" iconTone="tertiary" title={t("land.s4.title")} body={t("land.s4.body")} className="lg:col-span-5">
                <div className="flex items-start gap-gutter-sm rounded-md bg-warning-container p-gutter-md">
                  <Icon name="water_drop" className="mt-0.5 text-[20px] text-on-warning-container" />
                  <p className="font-body text-body-sm text-on-warning-container">{t("land.s4.tip")}</p>
                </div>
              </StepCard>
            </div>
          </div>
        </section>

        {/* Interactive preview */}
        <section id="pratinjau-aplikasi" className="scroll-mt-20 py-section">
          <div className="mx-auto flex max-w-6xl flex-col gap-gutter-xl px-gutter-lg">
            <SectionTitle kicker={t("land.pv.kicker")} title={t("land.pv.title")}>
              <div role="tablist" aria-label={t("land.pv.tabs")} className="flex flex-wrap items-center gap-gutter-sm rounded-full border border-outline-variant bg-surface-container-low p-1.5">
                {PREVIEW_TABS.map(({ id }) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    id={`tab-${id}`}
                    aria-selected={tab === id}
                    aria-controls="preview-panel"
                    onClick={() => setTab(id)}
                    className={`rounded-full px-4 py-2 font-label text-label-md transition-colors duration-[120ms] ${tab === id ? "bg-primary text-on-primary" : "text-on-surface-variant hover:text-on-surface"}`}
                  >
                    {t(`land.pv.tab.${id}`)}
                  </button>
                ))}
              </div>
            </SectionTitle>
            <div id="preview-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} className="rounded-xl border border-outline-variant bg-surface-container-lowest p-gutter-lg shadow-sm md:p-gutter-xl">
              <Panel />
            </div>
          </div>
        </section>

        {/* Call to action */}
        <section id="mulai-tanam" className="scroll-mt-20 py-section">
          <div className="mx-auto max-w-6xl px-gutter-lg">
            <div className="grid grid-cols-1 items-center overflow-hidden rounded-xl bg-primary text-on-primary lg:grid-cols-12">
              <div className="flex flex-col items-start gap-gutter-lg p-gutter-xl md:p-12 lg:col-span-7">
                <h2 className="font-display text-display-md-mobile text-on-primary text-balance md:text-display-md">{t("land.cta.title")}</h2>
                <p className="max-w-prose font-body text-body-lg text-on-primary-container text-pretty">{t("land.cta.body")}</p>
                <div className="flex flex-wrap items-center gap-gutter-md">
                  <button type="button" onClick={onOpenApp} className={buttonClass({ variant: "onPrimary", full: false })}>
                    <Icon name="rocket_launch" className="text-[20px]" />{t("land.cta.open")}
                  </button>
                  <button type="button" onClick={onRegister} className={buttonClass({ variant: "onPrimaryGhost", full: false })}>{t("land.register")}</button>
                </div>
              </div>
              <div className="h-full lg:col-span-5">
                <img src={PHOTOS.cabbage} alt={t("land.cta.alt")} className="h-64 w-full object-cover lg:h-full" />
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-outline-variant bg-surface-container-low py-gutter-xl">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-gutter-md px-gutter-lg sm:flex-row sm:items-center">
          <div className="flex items-center gap-gutter-sm">
            <Icon name="eco" className="text-[20px] text-primary" />
            <span className="font-display text-title-md text-on-surface">{t("app.name")} · {t("app.village")}</span>
          </div>
          <p className="font-body text-body-sm text-on-surface-variant">{t("land.footer")}</p>
        </div>
      </footer>
    </div>
  );
}
