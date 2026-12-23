package in.karai.alarm;

import android.app.*;
import android.content.*;

/** Wakes the service after a restart, every few minutes, and when a boat should be back. */
public class WakeReceiver extends BroadcastReceiver {
  @Override public void onReceive(Context c, Intent i) {
    if (Link.saved(c) == null || !Link.store(c).getBoolean("on", false)) return;
    String a = String.valueOf(i.getAction()); c.startForegroundService(new Intent(c, AlarmService.class).setAction(a.equals("overdue") ? "overdue" : "check"));
  }
  private static PendingIntent wake(Context c, String action) { return PendingIntent.getBroadcast(c, action.hashCode(), new Intent(c, WakeReceiver.class).setAction(action), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT); }
  static void plan(Context c) {
    AlarmManager m = c.getSystemService(AlarmManager.class); m.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, System.currentTimeMillis() + 540000, wake(c, "check"));
    long due = Link.store(c).getLong("due", 0); PendingIntent late = wake(c, "overdue");
    // Forty seconds after the relay would speak. An alarm clock wakes even a phone in deep sleep.
    if (due > 0) { if (android.os.Build.VERSION.SDK_INT < 31 || m.canScheduleExactAlarms()) m.setAlarmClock(new AlarmManager.AlarmClockInfo(due + 40000, late), late); else m.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, due + 40000, late); } else m.cancel(late);
  }
}
