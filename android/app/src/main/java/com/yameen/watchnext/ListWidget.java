// Author::ImaadUllahKhanYameen
// A home-screen widget with up to five lines of text. No pictures, ads or network.
package com.yameen.watchnext;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.view.View;
import android.widget.RemoteViews;
import java.text.ParseException;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

public abstract class ListWidget extends AppWidgetProvider {
    static final String STORE = "widgets";
    private static final int[] LINES = {R.id.line1, R.id.line2, R.id.line3, R.id.line4, R.id.line5};

    abstract String key();

    abstract int title();

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        for (int id : ids) {
            manager.updateAppWidget(id, draw(context));
        }
    }

    static void redraw(Context context, Class<? extends ListWidget> widget) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, widget));
        if (ids.length == 0) return;
        Intent intent = new Intent(context, widget);
        intent.setAction(AppWidgetManager.ACTION_APPWIDGET_UPDATE);
        intent.putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids);
        context.sendBroadcast(intent);
    }

    private RemoteViews draw(Context context) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_list);
        views.setTextViewText(R.id.title, context.getString(title()));
        Intent open = new Intent(context, MainActivity.class);
        views.setOnClickPendingIntent(R.id.root,
                PendingIntent.getActivity(context, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        int shown = 0;
        try {
            JSONObject data = new JSONObject(context.getSharedPreferences(STORE, Context.MODE_PRIVATE).getString("data", "{}"));
            int ink = colour(data.optString("ink"), Color.WHITE);
            views.setInt(R.id.root, "setBackgroundColor", colour(data.optString("bg"), Color.rgb(26, 18, 64)));
            views.setTextColor(R.id.title, colour(data.optString("accent"), Color.CYAN));
            JSONArray rows = data.optJSONArray(key());
            for (int i = 0; rows != null && i < rows.length() && shown < LINES.length; i++) {
                JSONObject row = rows.getJSONObject(i);
                String date = row.optString("date");
                String when = date.isEmpty() ? row.optString("note") : countdown(date);
                if (when == null) continue; // already out
                views.setTextViewText(LINES[shown], row.optString("name") + (when.isEmpty() ? "" : "  \u00b7  " + when));
                views.setTextColor(LINES[shown], ink);
                shown++;
            }
        } catch (JSONException ignored) {
            // damaged or missing data: show the empty message
        }
        for (int i = 0; i < LINES.length; i++) {
            views.setViewVisibility(LINES[i], i < shown ? View.VISIBLE : View.GONE);
        }
        views.setViewVisibility(R.id.empty, shown == 0 ? View.VISIBLE : View.GONE);
        return views;
    }

    private static int colour(String value, int fallback) {
        return value.matches("#[0-9a-fA-F]{6}") ? Color.parseColor(value) : fallback;
    }

    /** "today", "tomorrow", "in 5 days", or null once the day has passed. Worked out on each redraw. */
    private static String countdown(String date) {
        try {
            Date day = new SimpleDateFormat("yyyy-MM-dd", Locale.US).parse(date);
            Calendar today = Calendar.getInstance();
            today.set(Calendar.HOUR_OF_DAY, 0);
            today.set(Calendar.MINUTE, 0);
            today.set(Calendar.SECOND, 0);
            today.set(Calendar.MILLISECOND, 0);
            long days = Math.round((day.getTime() - today.getTimeInMillis()) / 86400000.0);
            if (days < 0) return null;
            return days == 0 ? "today" : days == 1 ? "tomorrow" : "in " + days + " days";
        } catch (ParseException e) {
            return "";
        }
    }
}
