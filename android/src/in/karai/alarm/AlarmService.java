package in.karai.alarm;

import android.app.*;
import android.content.*;
import android.content.pm.ServiceInfo;
import android.media.*;
import android.net.*;
import android.os.*;
import android.provider.Settings;
import java.text.DateFormat;
import java.util.Date;
import org.json.*;

/** Keeps the family's line open, and turns an alarm into a red screen and a siren at full volume. */
public class AlarmService extends Service {
  static final String QUIET = "quiet", LOUD = "alarm"; static volatile boolean connected; static volatile AlarmService now;
  private Link link; private volatile Link.Line line; private Thread worker; private volatile boolean stop;
  private AudioTrack siren; private int volumeWas = -1; private Vibrator shaker; private PowerManager.WakeLock awake; private long last;
  private final Handler main = new Handler(Looper.getMainLooper());

  static void start(Context c) { if (Link.saved(c) != null && Link.store(c).getBoolean("on", false)) c.startForegroundService(new Intent(c, AlarmService.class)); }
  String say(String key, Object... with) { return Say.get(link.tamil, key, with); }
  String name() { return link.from.isEmpty() ? say("boat") : link.from; }
  static String clock(long ms) { return DateFormat.getTimeInstance(DateFormat.SHORT).format(new Date(ms)); }

  @Override public IBinder onBind(Intent i) { return null; }
  @Override public void onCreate() {
    now = this; NotificationManager n = getSystemService(NotificationManager.class);
    n.createNotificationChannel(new NotificationChannel(QUIET, "Listening", NotificationManager.IMPORTANCE_LOW));
    // The siren is played by the app itself, as an alarm, so the notification stays silent.
    NotificationChannel loud = new NotificationChannel(LOUD, "Alarm", NotificationManager.IMPORTANCE_HIGH); loud.setSound(null, null); loud.setBypassDnd(true); loud.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC); n.createNotificationChannel(loud);
    getSystemService(ConnectivityManager.class).registerDefaultNetworkCallback(new ConnectivityManager.NetworkCallback() { @Override public void onAvailable(Network net) { Link.Line l = line; if (l != null) l.close(); synchronized (AlarmService.this) { AlarmService.this.notifyAll(); } } });
  }

  @Override public int onStartCommand(Intent intent, int flags, int id) {
    Link saved = Link.saved(this); if (saved == null) { stopSelf(); return START_NOT_STICKY; }
    boolean fresh = link == null || !link.secret.equals(saved.secret) || !link.relay.equals(saved.relay); link = saved; quiet();
    if (fresh || worker == null || !worker.isAlive()) { stop = true; if (line != null) line.close(); if (worker != null) worker.interrupt(); worker = new Thread(this::run); stop = false; last = 0; worker.start(); }
    String action = intent == null ? "" : String.valueOf(intent.getAction());
    if (action.equals("overdue")) overdueHere(); else if (action.equals("try")) { try { show(new JSONObject().put("kind", "test")); } catch (JSONException e) { /* Cannot happen. */ } } else if (action.equals("check")) check();
    WakeReceiver.plan(this); return START_STICKY;
  }
  @Override public void onDestroy() { stop = true; now = null; connected = false; if (line != null) line.close(); hush(); }

  private void quiet() {
    long due = Link.store(this).getLong("due", 0); String text = due > System.currentTimeMillis() ? say("watch", clock(due)) : say(connected ? "linked" : "wait");
    Notification n = new Notification.Builder(this, QUIET).setSmallIcon(R.drawable.icon).setContentTitle(say("title", name())).setContentText(text).setOngoing(true).setContentIntent(PendingIntent.getActivity(this, 1, new Intent(this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE)).build();
    if (Build.VERSION.SDK_INT >= 34) startForeground(1, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE); else startForeground(1, n);
  }
  private void state(boolean on) { connected = on; main.post(() -> { if (!stop && now == this) quiet(); MainActivity.refresh(); }); }

  // ---- The line ----

  private void run() {
    int tries = 0;
    while (!stop) {
      Thread beat = null;
      try (Link.Line l = link.new Line()) {
        line = l; tries = 0; state(true);
        beat = new Thread(() -> { try { while (!stop) { Thread.sleep(50000); l.ping(); } } catch (Exception e) { l.close(); } }); beat.start();
        l.listen(this::heard);
      } catch (Exception e) { android.util.Log.i("Karai", "The line closed: " + e); }
      if (beat != null) beat.interrupt(); if (stop) return; state(false);
      synchronized (this) { try { wait(Math.min(2000L << Math.min(tries++, 5), 60000)); } catch (InterruptedException e) { if (stop) return; } }
    }
  }
  /** A sleeping phone can miss that its line broke. */
  private void check() { Link.Line l = line; if (l != null && System.currentTimeMillis() - l.lastWord > 160000) l.close(); }

  private void heard(String text) throws JSONException {
    JSONObject got = new JSONObject(text);
    if (!got.has("history")) { one(got, false); return; }
    // After a gap, only what still matters: an alarm that nobody here has answered and that is not over.
    JSONArray all = got.getJSONArray("history"); JSONObject open = null;
    for (int i = 0; i < all.length(); i++) { JSONObject m = all.getJSONObject(i); if (m.getLong("n") <= last) continue; String kind = m.getString("kind"); if (kind.equals("alarm") || kind.equals("overdue")) open = m; else if (kind.equals("clear") || kind.equals("back")) open = null; if (!kind.equals("alarm") && !kind.equals("overdue") && !kind.equals("test")) one(m, true); else last = m.getLong("n"); }
    if (open != null && open.getLong("n") > Link.store(this).getLong("seen", 0)) { last = open.getLong("n") - 1; one(open, true); }
  }

  private void one(JSONObject m, boolean old) throws JSONException {
    long n = m.getLong("n"); if (n <= last) return; JSONObject data = link.open(m.getString("box")); last = n; if (data == null) return;
    String kind = m.getString("kind"); SharedPreferences.Editor keep = Link.store(this).edit();
    if (kind.equals("watch")) { long due = m.optLong("due"); if (due > System.currentTimeMillis()) { keep.putLong("due", due).putString("plan", data.toString()).apply(); WakeReceiver.plan(this); state(true); } }
    else if (kind.equals("back") || kind.equals("clear")) { keep.remove("due").remove("plan").apply(); WakeReceiver.plan(this); if (!old) main.post(this::over); state(true); }
    else if (kind.equals("alarm") || kind.equals("overdue") || kind.equals("test")) { if (kind.equals("overdue")) { keep.remove("due").remove("plan").apply(); WakeReceiver.plan(this); } JSONObject a = data.put("kind", kind).put("n", n); main.post(() -> show(a)); }
  }

  /** The return time passed. The phone keeps it too, so this works with no internet here. */
  private void overdueHere() {
    SharedPreferences s = Link.store(this); long due = s.getLong("due", 0); String plan = s.getString("plan", null);
    // The relay speaks first when there is a connection. This is the spare.
    if (due == 0 || plan == null || System.currentTimeMillis() < due) return;
    s.edit().remove("due").remove("plan").apply();
    try { show(new JSONObject(plan).put("kind", "overdue").put("due", due).put("offline", !connected)); } catch (JSONException e) { /* Damaged plan. */ }
  }

  // ---- The alarm ----

  static JSONObject current;
  private void show(JSONObject a) {
    current = a; if (awake == null) { awake = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "karai:alarm"); awake.setReferenceCounted(false); } awake.acquire(600000);
    String kind = a.optString("kind"), title = kind.equals("test") ? say("test") : kind.equals("overdue") ? say("late", name()) : say("sos", name());
    Intent open = new Intent(this, AlarmActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP); PendingIntent screen = PendingIntent.getActivity(this, 2, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    getSystemService(NotificationManager.class).notify(2, new Notification.Builder(this, LOUD).setSmallIcon(R.drawable.icon).setColor(0xffd7260f).setContentTitle(title).setContentText(kind.equals("test") ? say("fine") : say("first")).setCategory(Notification.CATEGORY_ALARM).setVisibility(Notification.VISIBILITY_PUBLIC).setOngoing(true).setContentIntent(screen).setFullScreenIntent(screen, true).build());
    ring();
    // A full-screen notification opens by itself on a locked phone. This opens it on a phone in use too.
    if (Settings.canDrawOverlays(this) || MainActivity.shown) startActivity(open);
  }

  private void ring() {
    AudioManager audio = getSystemService(AudioManager.class);
    try { if (volumeWas < 0) volumeWas = audio.getStreamVolume(AudioManager.STREAM_ALARM); audio.setStreamVolume(AudioManager.STREAM_ALARM, audio.getStreamMaxVolume(AudioManager.STREAM_ALARM), 0); } catch (SecurityException e) { /* The phone refused. It sounds at its own alarm volume. */ }
    if (siren != null) return;
    // Two hard tones in fast bursts, in the range where hearing is sharpest. It is not the government's alert tone.
    int rate = 22050, n = (int) (rate * 1.6); short[] wave = new short[n]; double phase = 0;
    for (int i = 0; i < n; i++) { double t = i / (double) rate, beat = t % 0.2; phase += 2 * Math.PI * (t % 0.4 < 0.2 ? 3000 : 2400) / rate; double edge = Math.max(0, Math.min(1, Math.min(beat / 0.004, (0.16 - beat) / 0.004))); wave[i] = t < 1.2 && beat < 0.16 ? (short) (Math.max(-1, Math.min(1, Math.sin(phase) * 1.8)) * edge * 32767) : 0; }
    siren = new AudioTrack.Builder().setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build()).setAudioFormat(new AudioFormat.Builder().setSampleRate(rate).setEncoding(AudioFormat.ENCODING_PCM_16BIT).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build()).setTransferMode(AudioTrack.MODE_STATIC).setBufferSizeInBytes(n * 2).build();
    siren.write(wave, 0, n); siren.setLoopPoints(0, n, -1); siren.play();
    shaker = getSystemService(Vibrator.class); shaker.vibrate(VibrationEffect.createWaveform(new long[] {0, 700, 200}, 0), new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build());
  }
  void hush() {
    if (siren != null) { siren.stop(); siren.release(); siren = null; } if (shaker != null) shaker.cancel();
    if (volumeWas >= 0) { try { getSystemService(AudioManager.class).setStreamVolume(AudioManager.STREAM_ALARM, volumeWas, 0); } catch (SecurityException e) { /* Leave it. */ } volumeWas = -1; }
    getSystemService(NotificationManager.class).cancel(2); if (awake != null && awake.isHeld()) awake.release();
  }
  private void over() { hush(); if (current != null && !current.optString("kind").equals("test")) AlarmActivity.over(say("back", name())); }

  void seen() {
    hush(); JSONObject a = current; if (a == null) return; boolean test = a.optString("kind").equals("test"); if (a.has("n")) Link.store(this).edit().putLong("seen", a.optLong("n")).apply();
    // A try-out on this phone alone has nobody to tell.
    if (!test || a.has("n")) tell("seen", test);
  }
  void tell(String kind, boolean test) { new Thread(() -> { for (int i = 0; i < 20 && !stop; i++) try { link.send(kind, new JSONObject().put("who", link.who).put("test", test).put("closed", true)); return; } catch (Exception e) { try { Thread.sleep(6000); } catch (InterruptedException x) { return; } } }).start(); }
}
