package in.karai.alarm;

import android.content.Context;
import android.content.SharedPreferences;
import android.net.Uri;
import android.util.Base64;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import javax.crypto.Cipher;
import javax.crypto.spec.*;
import javax.net.ssl.*;
import org.json.JSONObject;

/** The family's secret line: the same id, key and sealed boxes as js/alarm.js on the website. */
final class Link {
  final String secret, from, who, relay, site, id;
  final boolean tamil;
  private final byte[] key;

  private Link(String secret, String from, String who, String relay, String site, boolean tamil) throws Exception {
    this.secret = secret; this.from = from; this.who = who; this.relay = relay; this.site = site; this.tamil = tamil;
    StringBuilder hex = new StringBuilder(); for (byte b : hash("karai-id " + secret)) hex.append(String.format("%02x", b));
    id = hex.substring(0, 32); key = hash("karai-key " + secret);
  }

  static SharedPreferences store(Context c) { return c.getSharedPreferences("karai", Context.MODE_PRIVATE); }

  /** Null when the link is damaged or points anywhere but a secure address. */
  static Link read(String text) {
    try {
      Uri u = Uri.parse(text); String k = u.getQueryParameter("k"), r = u.getQueryParameter("r"), s = u.getQueryParameter("s");
      if (k == null || !k.matches("[\\w-]{24}") || !allowed(r) || !allowed(s)) return null;
      return new Link(k, cut(u.getQueryParameter("n")), cut(u.getQueryParameter("w")), r, s, "ta".equals(u.getQueryParameter("l")));
    } catch (Exception e) { return null; }
  }
  /** The family's web link, copied from a message or the page's address. The relay is the live site's own. */
  static String fromWeb(CharSequence text) {
    java.util.regex.Matcher m = java.util.regex.Pattern.compile("(https://[^\\s#?]+/)family\\.html[^\\s#]*#(\\S+)").matcher(text == null ? "" : text); if (!m.find()) return null;
    String made = "karai://family?" + m.group(2) + "&r=" + Uri.encode("https://karai-alarm.karai-ai.workers.dev") + "&s=" + Uri.encode(m.group(1)); return read(made) == null ? null : made;
  }
  static Link saved(Context c) { String text = store(c).getString("link", null); return text == null ? null : read(text); }

  /** Only https. The emulator's own computer is the one exception, for tests. */
  private static boolean allowed(String url) { if (url == null) return false; Uri u = Uri.parse(url); return u.getHost() != null && ("https".equals(u.getScheme()) || ("http".equals(u.getScheme()) && "10.0.2.2".equals(u.getHost()))); }
  private static String cut(String s) { return s == null ? "" : s.length() > 40 ? s.substring(0, 40) : s; }
  private static byte[] hash(String s) throws Exception { return MessageDigest.getInstance("SHA-256").digest(s.getBytes(StandardCharsets.UTF_8)); }
  private static final int B64 = Base64.URL_SAFE | Base64.NO_WRAP | Base64.NO_PADDING;

  String page() { Uri.Builder q = new Uri.Builder().appendQueryParameter("k", secret).appendQueryParameter("n", from).appendQueryParameter("w", who).appendQueryParameter("l", tamil ? "ta" : "en"); return site + "family.html#" + q.build().getEncodedQuery(); }

  JSONObject open(String box) {
    try {
      String[] part = box.split("\\."); Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
      c.init(Cipher.DECRYPT_MODE, new SecretKeySpec(key, "AES"), new GCMParameterSpec(128, Base64.decode(part[0], B64)));
      return new JSONObject(new String(c.doFinal(Base64.decode(part[1], B64)), StandardCharsets.UTF_8));
    } catch (Exception e) { return null; }
  }
  private String seal(JSONObject data) throws Exception {
    byte[] iv = new byte[12]; new SecureRandom().nextBytes(iv); Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
    c.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(key, "AES"), new GCMParameterSpec(128, iv));
    return Base64.encodeToString(iv, B64) + "." + Base64.encodeToString(c.doFinal(data.toString().getBytes(StandardCharsets.UTF_8)), B64);
  }

  private Socket connect() throws Exception {
    Uri u = Uri.parse(relay); boolean tls = "https".equals(u.getScheme()); int port = u.getPort() > 0 ? u.getPort() : tls ? 443 : 80;
    Socket s = new Socket(); s.connect(new InetSocketAddress(u.getHost(), port), 12000); s.setSoTimeout(15000);
    if (!tls) return s;
    SSLSocket t = (SSLSocket) ((SSLSocketFactory) SSLSocketFactory.getDefault()).createSocket(s, u.getHost(), port, true);
    SSLParameters p = t.getSSLParameters(); p.setEndpointIdentificationAlgorithm("HTTPS"); t.setSSLParameters(p); t.startHandshake(); return t;
  }
  private String head(String method, String what) { Uri u = Uri.parse(relay), s = Uri.parse(site); return method + " /family/" + id + "/" + what + " HTTP/1.1\r\nHost: " + u.getAuthority() + "\r\nOrigin: " + s.getScheme() + "://" + s.getAuthority() + "\r\n"; }

  /** Send one sealed message. Throws when the relay did not take it. */
  void send(String kind, JSONObject data) throws Exception {
    byte[] body = new JSONObject().put("kind", kind).put("box", seal(data.put("time", System.currentTimeMillis()))).toString().getBytes(StandardCharsets.UTF_8);
    try (Socket s = connect()) {
      OutputStream out = s.getOutputStream(); out.write((head("POST", "send") + "Content-Type: application/json\r\nContent-Length: " + body.length + "\r\nConnection: close\r\n\r\n").getBytes(StandardCharsets.US_ASCII)); out.write(body); out.flush();
      String line = new BufferedReader(new InputStreamReader(s.getInputStream())).readLine();
      if (line == null || !line.contains(" 200")) throw new IOException("The relay answered " + line);
    }
  }

  interface Heard { void message(String text) throws Exception; }

  /** A small WebSocket client (RFC 6455). It returns or throws when the line breaks. */
  final class Line implements Closeable {
    private final Socket socket; private final DataInputStream in; private final OutputStream out; volatile long lastWord = System.currentTimeMillis();
    Line() throws Exception {
      socket = connect(); in = new DataInputStream(new BufferedInputStream(socket.getInputStream())); out = socket.getOutputStream();
      byte[] nonce = new byte[16]; new SecureRandom().nextBytes(nonce);
      out.write((head("GET", "line") + "Upgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: " + Base64.encodeToString(nonce, Base64.NO_WRAP) + "\r\n\r\n").getBytes(StandardCharsets.US_ASCII)); out.flush();
      StringBuilder head = new StringBuilder(); while (head.indexOf("\r\n\r\n") < 0) { head.append((char) in.readUnsignedByte()); if (head.length() > 8000) throw new IOException("No answer"); }
      if (!head.toString().startsWith("HTTP/1.1 101")) throw new IOException("The relay refused the line");
      socket.setSoTimeout(150000);
    }
    void listen(Heard heard) throws Exception {
      ByteArrayOutputStream whole = new ByteArrayOutputStream();
      for (;;) {
        int a = in.readUnsignedByte(), b = in.readUnsignedByte(), op = a & 15; long n = b & 127; if (n == 126) n = in.readUnsignedShort(); else if (n == 127) n = in.readLong();
        if (n > 1000000) throw new IOException("Too long");
        byte[] data = new byte[(int) n]; in.readFully(data); lastWord = System.currentTimeMillis();
        if (op == 8) return; if (op == 9) { frame(10, data); continue; } if (op == 10) continue;
        whole.write(data); if ((a & 128) != 0) { String text = whole.toString("UTF-8"); whole.reset(); if (!text.equals("pong")) heard.message(text); }
      }
    }
    void ping() throws IOException { frame(1, "ping".getBytes(StandardCharsets.US_ASCII)); }
    private synchronized void frame(int op, byte[] data) throws IOException {
      byte[] mask = new byte[4]; new SecureRandom().nextBytes(mask); ByteArrayOutputStream f = new ByteArrayOutputStream(); f.write(128 | op); f.write(128 | data.length); f.write(mask);
      for (int i = 0; i < data.length; i++) f.write(data[i] ^ mask[i % 4]); out.write(f.toByteArray()); out.flush();
    }
    public void close() { try { socket.close(); } catch (IOException e) { /* Already closed. */ } }
  }
}
