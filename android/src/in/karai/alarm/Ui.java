package in.karai.alarm;

import android.app.Activity;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.view.*;
import android.widget.*;

/** Plain, large controls in Karai's colours. */
final class Ui {
  final Activity a; final LinearLayout box; private final float d;
  Ui(Activity a, int back) { this.a = a; d = a.getResources().getDisplayMetrics().density; box = new LinearLayout(a); box.setOrientation(LinearLayout.VERTICAL); int p = px(22); ScrollView s = new ScrollView(a); s.setFillViewport(true); s.setBackgroundColor(back); s.addView(box); a.setContentView(s);
    box.setPadding(p, px(36), p, p); s.setOnApplyWindowInsetsListener((v, i) -> { box.setPadding(p, i.getSystemWindowInsetTop() + px(18), p, i.getSystemWindowInsetBottom() + p); return i; }); }
  int px(float n) { return Math.round(n * d); }
  private <T extends View> T add(T v, int top) { LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-1, -2); p.topMargin = px(top); box.addView(v, p); return v; }
  TextView text(String s, float size, boolean bold, int color, int top) { TextView t = new TextView(a); t.setText(s); t.setTextSize(size); t.setTextColor(color); t.setTypeface(Typeface.create(bold ? "sans-serif-black" : "sans-serif", bold ? Typeface.BOLD : Typeface.NORMAL)); return add(t, top); }
  Button button(String s, float size, int fill, int ink, int top, Runnable press) { Button b = new Button(a); b.setText(s); b.setAllCaps(false); b.setTextSize(size); b.setTextColor(ink); b.setTypeface(Typeface.DEFAULT_BOLD); GradientDrawable g = new GradientDrawable(); g.setColor(fill); g.setCornerRadius(px(4)); g.setStroke(px(2), 0x66ffffff); b.setBackground(g); b.setPadding(px(14), px(16), px(14), px(16)); b.setOnClickListener(v -> press.run()); return add(b, top); }
}
