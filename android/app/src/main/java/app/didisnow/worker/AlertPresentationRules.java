package app.didisnow.worker;

/** Display-only rules; the server still authorizes every booking action. */
public final class AlertPresentationRules {
    private AlertPresentationRules() {}

    public static long deadline(long expires, long sent, int ttl, long now) {
        // Sending/receiving a push is not creation of an offer. Missing expiry
        // must be recovered from the worker's own server row before presentation.
        return expires > 0 ? expires : 0;
    }

    public static int remaining(long deadline, long now) {
        return (int) Math.min(Integer.MAX_VALUE, Math.max(0L, deadline - now));
    }

    public static boolean mayAccept(long originalDeadline, long now, boolean closed) {
        return !closed && originalDeadline > 0 && now < originalDeadline;
    }

    public static boolean mayOpenActivity(boolean foreground, boolean locked) {
        return foreground && !locked;
    }

    public static boolean mayAcknowledge(boolean attached, boolean visible, boolean focused,
                                         boolean closing, int remaining) {
        return attached && visible && focused && !closing && remaining > 0;
    }
}