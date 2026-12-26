package io.github.vincentchalamon.obiwanquinoa;

import android.Manifest;
import android.app.AlarmManager;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Intent;
import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;

/**
 * Programme une notification qui sonne comme une alarme, à la fin d'un minuteur.
 * @capacitor/local-notifications ne convient pas : ses notifications n'ont pas la catégorie "alarme",
 * sans laquelle Android 16 les rend muettes en mode silencieux.
 */
@CapacitorPlugin(
    name = "Timers",
    permissions = @Permission(alias = "notifications", strings = Manifest.permission.POST_NOTIFICATIONS)
)
public class TimersPlugin extends Plugin {

    /** Appelé aussi au démarrage, par BridgeActivity. */
    @Override
    protected void handleOnNewIntent(Intent intent) {
        openStep(intent);
    }

    @PluginMethod
    public void schedule(PluginCall call) {
        Intent intent = new Intent(getContext(), TimerReceiver.class)
            .putExtra("id", call.getInt("id"))
            .putExtra("title", call.getString("title"))
            .putExtra("text", call.getString("text"))
            .putExtra("recipeId", call.getString("recipeId"))
            .putExtra("step", call.getInt("step"));
        AlarmManager alarms = getContext().getSystemService(AlarmManager.class);
        PendingIntent alarm = pendingAlarm(call, intent);
        long at = call.getLong("at");
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, alarm);
        } else {
            // Avant Android 12, un téléphone en veille espace ces alarmes de 9 minutes, sauf celles d'un réveil.
            alarms.setAlarmClock(new AlarmManager.AlarmClockInfo(at, null), alarm);
        }
        call.resolve();
    }

    /** Annule l'alarme à venir, ou retire la notification affichée : le son s'arrête aussi. */
    @PluginMethod
    public void cancel(PluginCall call) {
        Intent intent = new Intent(getContext(), TimerReceiver.class);
        getContext().getSystemService(AlarmManager.class).cancel(pendingAlarm(call, intent));
        getContext().getSystemService(NotificationManager.class).cancel(call.getInt("id"));
        call.resolve();
    }

    private PendingIntent pendingAlarm(PluginCall call, Intent intent) {
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        return PendingIntent.getBroadcast(getContext(), call.getInt("id"), intent, flags);
    }

    /** L'événement est gardé jusqu'à ce que la page l'écoute : la notification peut démarrer l'application. */
    private void openStep(Intent intent) {
        String recipeId = intent.getStringExtra("recipeId");
        // Rouverte depuis les applications récentes, l'application reçoit à nouveau l'ancienne notification.
        boolean fromHistory = (intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0;
        if (recipeId == null || fromHistory) return;
        JSObject step = new JSObject().put("recipeId", recipeId).put("step", intent.getIntExtra("step", 0));
        intent.removeExtra("recipeId");
        notifyListeners("open", step, true);
    }
}
