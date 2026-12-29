package app.didisnow.worker;

/** Local cancellation only, never worker authentication. Shared lock makes clear/write atomic. */
public final class NativeAccountLifetime {
  private NativeAccountLifetime() {}
  public static final Object LOCK = new Object();
  private static final java.util.concurrent.atomic.AtomicLong epoch = new java.util.concurrent.atomic.AtomicLong();
  public static long capture() { return epoch.get(); }
  public static void invalidate() { epoch.incrementAndGet(); }
  public static boolean current(long held) { return epoch.get() == held; }
  /** A pending heartbeat must retain both its account epoch and exact stored owner. */
  public static boolean current(long held, String expectedOwner, String storedOwner) {
    return current(held) && expectedOwner != null && !expectedOwner.trim().isEmpty()
        && expectedOwner.equals(storedOwner);
  }
}
