package app.didisnow.worker;

/** Server-confirmed operational identity only; never an Auth UUID fallback. */
public final class OperationalHeartbeatRules {
    private OperationalHeartbeatRules() {}
    public static String workerId(int version, String status, String id, String bankRequirement, boolean restricted) {
        if (version != 1 || !"current".equals(status) || !"required".equals(bankRequirement) || restricted || id == null || !id.matches("(?i)^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$")) return null;
        return id;
    }
}
