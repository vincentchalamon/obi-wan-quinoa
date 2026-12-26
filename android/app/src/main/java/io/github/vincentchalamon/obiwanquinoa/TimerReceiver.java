package io.github.vincentchalamon.obiwanquinoa;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.net.Uri;

/** Réveillé par Android à la fin d'un minuteur, même si l'application est fermée. */
public class TimerReceiver extends BroadcastReceiver {

    // Android fige les réglages d'un canal à sa création : pour les changer, changer aussi ce nom.
    private static final String CHANNEL = "timers";

    @Override
    public void onReceive(Context context, Intent alarm) {
        int id = alarm.getIntExtra("id", 0);
        Intent open = new Intent(context, MainActivity.class)
            .putExtra("recipeId", alarm.getStringExtra("recipeId"))
            .putExtra("step", alarm.getIntExtra("step", 0));
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;

        Notification notification = new Notification.Builder(context, CHANNEL)
            .setCategory(Notification.CATEGORY_ALARM)
            .setSmallIcon(R.drawable.ic_stat_timer)
            .setColor(context.getColor(R.color.brand))
            .setContentTitle(alarm.getStringExtra("title"))
            .setContentText(alarm.getStringExtra("text"))
            .setContentIntent(PendingIntent.getActivity(context, id, open, flags))
            .setAutoCancel(true)
            .build();
        context.getSystemService(NotificationManager.class).notify(id, notification);
    }

    /** Usage "alarme" : sonne en mode silencieux. Importance par défaut : pas de fenêtre qui surgit. */
    static void createChannel(Context context) {
        NotificationChannel channel = new NotificationChannel(
            CHANNEL,
            context.getString(R.string.timer_channel),
            NotificationManager.IMPORTANCE_DEFAULT
        );
        AudioAttributes attributes = new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ALARM)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build();
        channel.setSound(Uri.parse("android.resource://" + context.getPackageName() + "/raw/alarm"), attributes);
        channel.enableVibration(true);
        context.getSystemService(NotificationManager.class).createNotificationChannel(channel);
    }
}
