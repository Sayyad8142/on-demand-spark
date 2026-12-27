import { useEffect } from "react";
import { markCancellationDisplayed } from "@/lib/customerCancellation";
import { Link } from "react-router-dom";
import { displayText, useWorkerLanguage } from "@/i18n/display";
import i18n from "@/i18n/config";
import { cancellationMessages } from "@/i18n/cancellationMessages";
import type { CancellationDetail } from "@/lib/customerCancellation";

/** Existing cancellation presentation, restored independently of booking offer UI. */
export default function CancellationAlert({ detail, onClose }: { detail: CancellationDetail; onClose: () => void }) {
  // Critical cancellation text must not depend on the larger lazy screen-language bundle.
  for (const language of ["en", "hi", "te"] as const) {
    if (!i18n.getResource(language, "translation", "worker.BOOKING_CANCELLED")) {
      i18n.addResourceBundle(language, "translation", { worker: cancellationMessages[language] }, true, false);
    }
  }
  useWorkerLanguage();
  useEffect(() => { markCancellationDisplayed(detail); }, [detail]);
  return (
    <div role="alertdialog" aria-modal="true" aria-labelledby="cancellation-title" className="fixed inset-0 z-[120] flex items-center justify-center bg-red-600 p-5 text-white">
      <div className="w-full max-w-sm text-center">
        <div aria-hidden="true" className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-white text-5xl font-bold text-red-600">×</div>
        <h2 id="cancellation-title" className="text-3xl font-extrabold uppercase">{displayText("BOOKING CANCELLED")}</h2>
        <p className="mt-5 break-all text-sm">{displayText("Booking ID")}: {detail.bookingId}</p>
        {(detail.scheduledDate || detail.scheduledTime) && <p className="mt-2 font-semibold">{detail.scheduledDate} {detail.scheduledTime} IST</p>}
        <p className="mt-5 text-lg font-semibold">{displayText(detail.kind === "before_start" ? "Do not go to the flat" : "This booking was cancelled after work started")}</p>
        {detail.kind === "after_start" && <Link to="/contact-support" onClick={onClose} className="mt-5 block underline">{displayText("Contact Support")}</Link>}
        <button autoFocus onClick={onClose} className="mt-8 w-full rounded-xl bg-white py-4 text-lg font-bold text-red-700">{displayText("OK, Understood")}</button>
      </div>
    </div>
  );
}