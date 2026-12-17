import Icon from "./Icon.jsx";

// Pill buttons from the Stitch design. variant: primary | secondary (white with outline) | tonal | ghost.
const VARIANTS = {
  primary: "bg-primary text-on-primary hover:bg-primary-container",
  secondary: "bg-surface-container-lowest text-primary border border-outline-variant hover:bg-surface-variant",
  tonal: "bg-secondary-container text-on-secondary-container hover:bg-surface-variant",
  ghost: "text-on-surface-variant hover:text-primary",
  onPrimary: "bg-surface-container-lowest text-primary hover:bg-surface-variant",
  onPrimaryGhost: "text-on-primary-container hover:text-on-primary",
};
const SIZES = { lg: "px-6 py-3.5", md: "px-4 py-2.5", sm: "px-5 py-2.5" };

export function buttonClass({ variant = "primary", size = "lg", full = false, className = "" } = {}) {
  return `inline-flex items-center justify-center gap-gutter-sm rounded-full font-label text-label-lg transition-colors duration-[120ms] ease-state-change disabled:opacity-60 ${VARIANTS[variant]} ${SIZES[size]} ${full ? "w-full" : ""} ${className}`;
}

export default function Button({ variant, size, full = true, icon, iconFilled, className, children, type = "button", ...rest }) {
  return (
    <button type={type} {...rest} className={buttonClass({ variant, size, full, className })}>
      {icon && <Icon name={icon} filled={iconFilled} className="text-[20px]" />}
      <span>{children}</span>
    </button>
  );
}
