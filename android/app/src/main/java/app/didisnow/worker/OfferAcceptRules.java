package app.didisnow.worker;

import java.util.Locale;

/** Display-only decisions. Only the authenticated accept RPC can assign work. */
public final class OfferAcceptRules {
    private OfferAcceptRules() {}
    /** Prefer recognized additive Admin codes, retaining legacy responses. */
    public static String serverError(String code, String legacy) {
        if (code == null) return legacy;
        switch (code) {
            case "NOT_AUTHENTICATED": return "session-expired";
            case "OFFER_EXPIRED": return "offer-expired";
            case "ALREADY_ASSIGNED": return "already-assigned";
            case "WORKER_BUSY": return "Worker is already busy";
            case "WORKER_UNAVAILABLE": return "You are not available";
            case "WORKER_BLOCKED": return "Your account is blocked";
            case "WORKER_INACTIVE": return "Your account is not active";
            case "SERVICE_MISMATCH": case "COMMUNITY_MISMATCH": return "Account mismatch";
            case "VALIDATION_REFUSED": return "Your account is not eligible";
            case "APP_UPDATE_REQUIRED": return "app-update-required";
            case "ACCEPTANCE_CLOSED": return "acceptance-closed";
            case "SCHEDULED_NOT_OPEN": return "Scheduled booking is not open for acceptance yet.";
            case "BOOKING_NOT_FOUND": return "booking-not-found";
            case "WORKER_NOT_FOUND": case "NOT_OFFERED": return "not-offered";
            case "INVALID_ARGUMENT": case "OFFER_IDENTITY_REQUIRED": case "STALE_GENERATION":
            case "BOOKING_CLOSED": case "OFFER_CLOSED": case "PREFERRED_WORKER_RESERVED": return "offer-closed";
            case "RETRYABLE_DATABASE_ERROR": case "DATABASE_REJECTED": return "Unable to confirm. Please try again.";
            default: return legacy;
        }
    }
    public static String outcome(String error) {
        String text = error == null ? "" : error.toLowerCase(Locale.ROOT).trim();
        if (text.contains("BOOKING_ACCEPTANCE_CLOSED:".toLowerCase(Locale.ROOT)) || text.contains("acceptance-closed")) return "closed";
        if (text.matches(".*(session|log ?in|jwt|token|network|fetch|connection|offline|timed out|timeout).*")) return "retry";
        if (text.matches(".*(already|taken|expired|no longer|not available|unavailable|not pending|not open|assigned|cancel|not found|closed|not eligible|not offered|not-offered|request-not-found|duplicate offer).*")) return "gone";
        return "retry";
    }
    public static String messageKey(String error) {
        String text = error == null ? "" : error.toLowerCase(Locale.ROOT);
        if (text.matches(".*(session|log ?in|jwt|token|authenticated).*")) return "session";
        if (text.contains("app-update-required")) return "update";
        if (text.contains("busy")) return "busy";
        if (text.matches(".*(blocked|not active|not eligible|mismatch).*")) return "eligibility";
        if (text.contains("not available") || text.contains("not_available")) return "offline";
        if (text.contains("cancel")) return "cancelled";
        if (text.contains("expired")) return "expired";
        if (text.matches(".*(already|assigned|taken).*")) return "taken";
        if (text.contains("closed") || text.contains("not-offered") || text.contains("not offered") || text.contains("request-not-found")) return "closed";
        if (text.matches(".*(network|fetch|connection|timed out|timeout).*")) return "network";
        return "retry";
    }
    public static boolean active(String status, long deadline, long now) {
        return ("pending".equals(status) || "sent".equals(status) || "queued".equals(status)) && deadline > now;
    }
    public static boolean closureApplies(long visibleDeadline, long closedDeadline) {
        return closedDeadline > 0 && visibleDeadline > 0 && visibleDeadline <= closedDeadline;
    }
}