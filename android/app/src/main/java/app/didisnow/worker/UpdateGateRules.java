package app.didisnow.worker;

/** Only a fresh Admin force decision AND an installable Play build can stop a NEW Accept. */
public final class UpdateGateRules {
  private UpdateGateRules() {}
  public static boolean requiresUpdate(String app, String platform, String decision,
      long installed, long reported, long minimum, long latest, long available) {
    return "worker".equals(app) && "android".equals(platform) && "force".equals(decision)
        && installed > 0 && reported == installed && minimum > installed
        && latest >= minimum && available >= minimum;
  }
}