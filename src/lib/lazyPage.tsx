import { lazy, type ComponentType } from "react";
import { displayText } from "@/i18n/display";

function LoadFailed() {
  return (
    <div role="alert" className="flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">
      <p className="text-muted-foreground">{displayText("Could not connect to Didi Now.")}</p>
      <button type="button" onClick={() => window.location.reload()} className="min-h-12 rounded-lg bg-primary px-6 font-semibold text-primary-foreground">
        {displayText("Try again")}
      </button>
    </div>
  );
}

/**
 * Screen loaded on demand. One quick retry covers a network blip; a second
 * failure shows a retry button instead of a blank screen or endless spinner.
 */
export function lazyPage<P extends object>(load: () => Promise<{ default: ComponentType<P> }>) {
  return lazy(async () => {
    try { return await load(); } catch {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      try { return await load(); } catch { return { default: LoadFailed as unknown as ComponentType<P> }; }
    }
  });
}
