import { Component } from "react";
import { useI18n } from "../i18n.jsx";
import Button from "./Button.jsx";
import Icon from "./Icon.jsx";

function CrashCard({ onHome }) {
  const { t } = useI18n();
  return (
    <div role="alert" className="flex min-h-[60vh] flex-col items-center justify-center gap-gutter-md px-gutter-md text-center">
      <span className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-warning-container text-on-warning-container">
        <Icon name="warning" className="text-[28px]" />
      </span>
      <h1 className="font-display text-headline-md text-on-surface">{t("crash.title")}</h1>
      <p className="max-w-sm font-body text-body-md text-on-surface-variant text-pretty">{t("crash.body")}</p>
      <div className="flex w-full max-w-xs flex-col gap-gutter-sm">
        <Button icon="refresh" onClick={() => window.location.reload()}>{t("crash.reload")}</Button>
        <Button variant="secondary" onClick={onHome}>{t("crash.home")}</Button>
      </div>
    </div>
  );
}

// Catches a rendering error in one screen so the app shows a message instead of going blank.
export default class ErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error("Screen crashed:", error, info.componentStack);
  }

  render() {
    return this.state.error ? <CrashCard onHome={this.props.onHome} /> : this.props.children;
  }
}
