// Rounded status pills from the Stitch design.
const TONES = {
  secondary: "bg-secondary-container text-on-secondary-container",
  primary: "bg-primary text-on-primary",
  warning: "bg-warning-container text-on-warning-container",
  surface: "bg-surface-container text-on-surface",
  muted: "bg-surface-container text-on-surface-variant",
  error: "bg-error-container text-on-error-container",
  white: "bg-surface-container-lowest text-primary",
  whiteWarning: "bg-surface-container-lowest text-on-warning-container",
};
const SIZES = { sm: { pad: "px-2.5 py-0.5", text: "text-label-sm" }, md: { pad: "px-3 py-1", text: "text-label-md" } };

// dot: a small green "live" dot before the text. mono: numbers in JetBrains Mono.
export default function Badge({ tone = "secondary", size = "md", mono = false, dot = false, className = "", children, ...rest }) {
  const { pad, text } = SIZES[size];
  const font = mono ? "font-mono text-mono-sm tabular-nums" : `font-label ${text}`;
  return (
    <span {...rest} className={`inline-flex shrink-0 items-center gap-gutter-xs rounded-full ${pad} ${font} ${TONES[tone]} ${className}`}>
      {dot && <span className="h-2 w-2 rounded-full bg-success" aria-hidden="true" />}
      {children}
    </span>
  );
}
