package in.karai.alarm;

import android.Manifest;
import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.*;
import android.provider.Settings;

/** Set-up: takes the family link, asks for what the alarm needs, and shows whether it is on. */
public class MainActivity extends Activity {
  static volatile boolean shown; private static MainActivity me;
  @Override protected void onCreate(Bundle b) { super.onCreate(b); take(getIntent()); }
  @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); take(i); draw(); }
  @Override protected void onResume() { super.onResume(); shown = true; me = this; AlarmService.start(this); draw(); }
  @Override protected void onPause() { super.onPause(); shown = false; me = null; }
  static void refresh() { if (me != null) me.draw(); }

  private void take(Intent i) {
    if (i == null || i.getData() == null || Link.read(i.getDataString()) == null) return;
    String text = i.getDataString(); i.setData(null); SharedPreferences s = Link.store(this); Link old = Link.saved(this), next = Link.read(text);
    // Another website could open this address, so a different family needs a yes.
    if (old != null && !old.secret.equals(next.secret)) { new AlertDialog.Builder(this).setMessage(Say.get(next.tamil, "title", next.from) + "?").setPositiveButton("OK", (d, w) -> keep(text, s)).setNegativeButton("✕", null).show(); return; }
    keep(text, s);
  }
  private void keep(String text, SharedPreferences s) {
    boolean same = Link.saved(this) != null && Link.saved(this).secret.equals(Link.read(text).secret); SharedPreferences.Editor e = s.edit().putString("link", text).putBoolean("on", true); if (!same) e.remove("seen").remove("due").remove("plan"); e.apply();
    AlarmService.start(this); Link link = Link.read(text); new Thread(() -> { for (int i = 0; i < 5; i++) try { link.send("ready", new org.json.JSONObject().put("who", link.who).put("closed", true).put("app", true)); return; } catch (Exception x) { SystemClock.sleep(4000); } }).start(); draw();
  }

  private void draw() {
    Ui ui = new Ui(this, 0xff0a2240); Link link = Link.saved(this); int white = 0xffffffff, soft = 0xffa9c1dc, navy = 0xff061730, lift = 0xff12335c; ui.text("கரை Karai", 17, true, soft, 0);
    if (link == null) { boolean ta = "ta".equals(java.util.Locale.getDefault().getLanguage()); ui.text("Karai Alarm", 34, true, white, 18); ui.text(Say.get(ta, "nolink"), 19, false, white, 12); ui.text(Say.get(ta, "how"), 19, false, white, 22); ui.button(Say.get(ta, "paste"), 22, white, navy, 10, () -> paste(ta)); return; }
    boolean ta = link.tamil, on = Link.store(this).getBoolean("on", false); String name = link.from.isEmpty() ? Say.get(ta, "boat") : link.from; long due = Link.store(this).getLong("due", 0);
    ui.text(on ? Say.get(ta, "on") : Say.get(ta, "title", name), 34, true, white, 18);
    if (on) ui.text("●  " + Say.get(ta, AlarmService.connected ? "linked" : "wait"), 18, false, AlarmService.connected ? 0xff7cc0ff : 0xffffc21f, 8); if (on && due > System.currentTimeMillis()) ui.text(Say.get(ta, "watch", AlarmService.clock(due)), 19, true, 0xffffc21f, 8);
    ui.text(Say.get(ta, "intro", name), 18, false, white, 12);
    if (!on) { ui.button(Say.get(ta, "on"), 22, white, navy, 20, () -> { Link.store(this).edit().putBoolean("on", true).apply(); AlarmService.start(this); draw(); }); return; }
    boolean note = Build.VERSION.SDK_INT < 33 || checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED, full = Build.VERSION.SDK_INT < 34 || getSystemService(NotificationManager.class).canUseFullScreenIntent(), over = Settings.canDrawOverlays(this), batt = getSystemService(PowerManager.class).isIgnoringBatteryOptimizations(getPackageName()); Uri self = Uri.parse("package:" + getPackageName());
    if (!(note && full && over && batt)) ui.text(Say.get(ta, "allow"), 20, true, 0xffffc21f, 22);
    if (!note) ui.button(Say.get(ta, "p_note"), 18, white, navy, 8, () -> requestPermissions(new String[] {Manifest.permission.POST_NOTIFICATIONS}, 1));
    if (!full) ui.button(Say.get(ta, "p_full"), 18, white, navy, 8, () -> settings("android.settings.MANAGE_APP_USE_FULL_SCREEN_INTENT", self));
    if (!over) ui.button(Say.get(ta, "p_over"), 18, white, navy, 8, () -> settings(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, self));
    if (!batt) ui.button(Say.get(ta, "p_batt"), 18, white, navy, 8, () -> settings(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, self));
    // Nothing tells an app whether these makers' own switches are on, so the note stays.
    if (Build.MANUFACTURER.toLowerCase(java.util.Locale.ROOT).matches("xiaomi|redmi|poco|oppo|realme|vivo|iqoo|oneplus|huawei|honor|tecno|infinix|itel")) { ui.text(Say.get(ta, "maker"), 17, false, 0xffffc21f, 22); ui.button(Say.get(ta, "makergo"), 18, white, navy, 8, () -> settings(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, self)); }
    ui.button(Say.get(ta, "try"), 18, lift, white, 22, () -> startForegroundService(new Intent(this, AlarmService.class).setAction("try")));
    ui.button(Say.get(ta, "paste"), 16, 0xff0a2240, soft, 10, () -> paste(ta));
    ui.button(Say.get(ta, "stopall"), 16, 0xff0a2240, soft, 10, () -> { Link.store(this).edit().putBoolean("on", false).apply(); stopService(new Intent(this, AlarmService.class)); draw(); });
  }
  private void paste(boolean ta) {
    ClipData c = getSystemService(ClipboardManager.class).getPrimaryClip(); String link = c == null || c.getItemCount() == 0 ? null : Link.fromWeb(c.getItemAt(0).coerceToText(this));
    if (link == null) new AlertDialog.Builder(this).setMessage(Say.get(ta, "bad")).setPositiveButton("OK", null).show(); else keep(link, Link.store(this));
  }
  private void settings(String action, Uri data) { try { startActivity(new Intent(action, data)); } catch (ActivityNotFoundException e) { startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, data)); } }
  @Override public void onRequestPermissionsResult(int c, String[] p, int[] r) { draw(); }
}
