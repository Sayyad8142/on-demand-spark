import { Capacitor, registerPlugin } from "@capacitor/core";

const overlay = registerPlugin<{ showConfirmedCancellation(o: { bookingId: string }): Promise<{ handled: boolean }> }>("OverlayPlugin");
/** Native independently re-reads own cancellation; never authorizes from JS or push values. */
export async function presentNativeCancellation(bookingId: string): Promise<boolean> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== "android") return false;
  try { return (await overlay.showConfirmedCancellation({ bookingId })).handled === true; }
  catch { return false; } // Older/missing plugin must not suppress the restored app screen.
}