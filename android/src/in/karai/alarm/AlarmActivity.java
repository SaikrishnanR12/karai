package in.karai.alarm;

import android.animation.*;
import android.app.*;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.view.*;
import android.widget.TextView;
import org.json.JSONObject;

/** The red screen. It opens over the lock screen and stays until someone answers. */
public class AlarmActivity extends Activity {
  static AlarmActivity shown; private TextView title, line; private ValueAnimator pulse;

  @Override protected void onCreate(Bundle b) { super.onCreate(b); shown = this; getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); if (android.os.Build.VERSION.SDK_INT >= 27) { setShowWhenLocked(true); setTurnScreenOn(true); } else getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON); draw(); }
  @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); draw(); }
  @Override protected void onDestroy() { super.onDestroy(); if (shown == this) shown = null; if (pulse != null) pulse.cancel(); }
  @Override public void onBackPressed() { /* Press the button. A pocket must not end an alarm. */ }

  private void draw() {
    JSONObject a = AlarmService.current; Link link = Link.saved(this); if (a == null || link == null) { finish(); return; }
    boolean ta = link.tamil; String kind = a.optString("kind"), name = link.from.isEmpty() ? Say.get(ta, "boat") : link.from; boolean test = kind.equals("test"), late = kind.equals("overdue");
    Ui ui = new Ui(this, test ? 0xff0a2240 : 0xffd7260f); if (pulse != null) pulse.cancel(); View back = (View) ui.box.getParent(); if (test) paint(back, 0xff0a2240);
    if (!test) { pulse = ValueAnimator.ofObject(new ArgbEvaluator(), 0xffd7260f, 0xff6e0f05); pulse.setDuration(700); pulse.setRepeatCount(-1); pulse.setRepeatMode(ValueAnimator.REVERSE); pulse.addUpdateListener(v -> paint(back, (int) v.getAnimatedValue())); pulse.start(); }
    ui.text("கரை Karai", 17, true, 0xffffffff, 0);
    title = ui.text(test ? Say.get(ta, "test") : late ? Say.get(ta, "late", name) : Say.get(ta, "sos", name), 40, true, 0xffffffff, 18);
    StringBuilder s = new StringBuilder(test ? Say.get(ta, "fine") : late ? Say.get(ta, "lateline", AlarmService.clock(a.optLong("due"))) : Say.get(ta, "danger"));
    if (a.optBoolean("offline")) s.append("\n").append(Say.get(ta, "offline")); if (!a.optString("boat").isEmpty()) s.append("\n").append(a.optString("boat")); if (a.optInt("people") > 0) s.append(" · ").append(Say.get(ta, "people", a.optInt("people")));
    line = ui.text(s.toString(), 20, false, 0xffffffff, 12);
    View[] seen = new View[1]; seen[0] = ui.button(Say.get(ta, "seen"), 24, 0xffffffff, 0xff061730, 22, () -> { if (AlarmService.now != null) AlarmService.now.seen(); if (test) { finish(); return; } seen[0].setVisibility(View.GONE); if (pulse != null) pulse.cancel(); paint(back, 0xffb01c0a); });
    if (test) return;
    ui.text(Say.get(ta, "first"), 18, false, 0xffffffff, 18);
    // ACTION_DIAL only opens the dialler. The person presses call.
    ui.button(Say.get(ta, "guard"), 20, 0xff7a1206, 0xffffffff, 12, () -> go(new Intent(Intent.ACTION_DIAL, Uri.parse("tel:1554"))));
    ui.button(Say.get(ta, "where"), 20, 0xff12335c, 0xffffffff, 10, () -> go(new Intent(Intent.ACTION_VIEW, Uri.parse(link.page()))));
  }
  /** The bars above and below take the same colour. */
  private void paint(View back, int colour) { back.setBackgroundColor(colour); getWindow().setStatusBarColor(colour); getWindow().setNavigationBarColor(colour); }
  private void go(Intent i) { KeyguardManager k = getSystemService(KeyguardManager.class); if (k.isKeyguardLocked()) k.requestDismissKeyguard(this, null); try { startActivity(i); } catch (android.content.ActivityNotFoundException e) { /* No app for it. */ } }
  static void over(String text) { AlarmActivity s = shown; if (s == null) return; if (s.pulse != null) s.pulse.cancel(); Ui ui = new Ui(s, 0xff0a2240); s.paint((View) ui.box.getParent(), 0xff0a2240); ui.text("கரை Karai", 17, true, 0xffffffff, 0); ui.text(text, 34, true, 0xffffffff, 18); ui.button("OK", 22, 0xffffffff, 0xff061730, 22, s::finish); }
}
