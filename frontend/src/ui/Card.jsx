import Icon from "./Icon.jsx";

// White card with an outline, the base surface of every Stitch screen.
export function Card({ as: Tag = "section", className = "", children, ...rest }) {
  return (
    <Tag {...rest} className={`rounded-xl border border-outline-variant bg-surface-container-lowest p-gutter-md ${className}`}>
      {children}
    </Tag>
  );
}

// The 3-column grey strip of small facts on plot cards: [{ label, value, mono, accent }].
export function StatStrip({ items, className = "" }) {
  return (
    <div className={`grid grid-cols-3 gap-gutter-sm rounded-md bg-surface-container-low p-gutter-sm ${className}`}>
      {items.map((it) => (
        <div key={it.label} className="min-w-0">
          <p className="truncate font-label text-label-sm text-on-surface-variant">{it.label}</p>
          <p className={`truncate ${it.mono ? "font-mono text-mono-md tabular-nums" : "font-title text-title-md"} ${it.accent ? "text-primary" : "text-on-surface"}`}>
            {it.value ?? "-"}
          </p>
        </div>
      ))}
    </div>
  );
}

// A card that opens and closes, for the details the Stitch design leaves out (charts, history, extra fields).
export function Collapsible({ title, subtitle, icon, defaultOpen = false, className = "", children }) {
  return (
    <details open={defaultOpen} className={`group rounded-xl border border-outline-variant bg-surface-container-lowest ${className}`}>
      <summary className="flex items-center gap-gutter-sm rounded-xl p-gutter-md">
        {icon && <Icon name={icon} className="text-[20px] text-primary" />}
        <span className="min-w-0 flex-1">
          <span className="block font-title text-title-md text-on-surface">{title}</span>
          {subtitle && <span className="block font-body text-body-sm text-on-surface-variant">{subtitle}</span>}
        </span>
        <Icon name="keyboard_arrow_down" className="chevron text-[22px] text-on-surface-variant transition-transform duration-[120ms]" />
      </summary>
      <div className="flex flex-col gap-gutter-md px-gutter-md pb-gutter-md">{children}</div>
    </details>
  );
}

export function ProgressBar({ percent, color = "bg-primary", label }) {
  const v = Math.max(0, Math.min(100, Math.round(percent)));
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-surface-container-high" role="progressbar" aria-valuenow={v} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <div className={`h-full rounded-full transition-all ${color}`} style={{ width: `${v}%` }} />
    </div>
  );
}
