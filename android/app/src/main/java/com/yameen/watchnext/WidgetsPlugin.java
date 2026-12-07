// Author::ImaadUllahKhanYameen
// Saves what the app wants shown and redraws the widgets.
package com.yameen.watchnext;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "Widgets")
public class WidgetsPlugin extends Plugin {
    @PluginMethod
    public void update(PluginCall call) {
        String data = call.getString("data");
        if (data == null || data.length() > 20000) {
            call.reject("Bad data");
            return;
        }
        Context context = getContext();
        context.getSharedPreferences(ListWidget.STORE, Context.MODE_PRIVATE).edit().putString("data", data).apply();
        ListWidget.redraw(context, NextWidget.class);
        ListWidget.redraw(context, ComingWidget.class);
        call.resolve();
    }

    @PluginMethod
    public void pin(PluginCall call) {
        boolean asked = false;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            AppWidgetManager manager = AppWidgetManager.getInstance(getContext());
            Class<?> widget = "coming".equals(call.getString("kind")) ? ComingWidget.class : NextWidget.class;
            asked = manager.isRequestPinAppWidgetSupported()
                    && manager.requestPinAppWidget(new ComponentName(getContext(), widget), null, null);
        }
        JSObject result = new JSObject();
        result.put("asked", asked);
        call.resolve(result);
    }
}
