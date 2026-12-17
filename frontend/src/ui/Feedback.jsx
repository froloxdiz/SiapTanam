import { useI18n } from "../i18n.jsx";
import Button from "./Button.jsx";
import Icon from "./Icon.jsx";

// Yellow notice, for example "Data contoh. Sensor masih disimulasikan ...". lead is shown in bold.
export function Banner({ lead, children, icon = "info" }) {
  return (
    <div className="flex items-start gap-gutter-sm rounded-lg bg-warning-container p-gutter-md">
      <Icon name={icon} className="mt-0.5 text-[20px] text-on-warning-container" />
      <p className="font-body text-body-sm text-on-warning-container">
        {lead && <strong className="font-semibold">{lead} </strong>}
        {children}
      </p>
    </div>
  );
}

export function ErrorBox({ children }) {
  return (
    <div role="alert" className="flex items-start gap-gutter-sm rounded-lg bg-error-container p-gutter-md">
      <Icon name="error" className="mt-0.5 text-[20px] text-on-error-container" />
      <p className="font-body text-body-sm text-on-error-container">{children}</p>
    </div>
  );
}

export function ErrorState({ message, onRetry }) {
  const { t } = useI18n();
  return (
    <div className="flex flex-col gap-gutter-sm">
      <ErrorBox>{message}</ErrorBox>
      {onRetry && <Button variant="secondary" icon="refresh" onClick={onRetry}>{t("common.retry")}</Button>}
    </div>
  );
}

export function EmptyState({ icon = "eco", title, body, children }) {
  return (
    <div className="flex flex-col items-center gap-gutter-sm rounded-xl border border-dashed border-outline-variant bg-surface-container-lowest p-gutter-lg text-center">
      <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-secondary-container text-primary">
        <Icon name={icon} className="text-[24px]" />
      </span>
      {title && <p className="font-title text-title-md text-on-surface">{title}</p>}
      {body && <p className="font-body text-body-sm text-on-surface-variant text-pretty">{body}</p>}
      {children && <div className="mt-gutter-xs flex w-full flex-col gap-gutter-sm">{children}</div>}
    </div>
  );
}

export function Skeleton({ className = "h-24" }) {
  return <div className={`animate-pulse rounded-xl bg-surface-container ${className}`} />;
}

// A column of skeleton cards with an optional caption, marked busy for screen readers.
export function Loading({ count = 2, height = "h-36", caption }) {
  return (
    <div aria-busy="true" className="flex flex-col gap-gutter-md">
      {Array.from({ length: count }).map((_, i) => <Skeleton key={i} className={height} />)}
      {caption && <p className="text-center font-body text-body-sm text-on-surface-variant">{caption}</p>}
    </div>
  );
}
