package io.github.vincentchalamon.obiwanquinoa;

import android.content.Intent;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Reçoit un texte du menu "Partager" d'une autre application, le plus souvent un lien. */
@CapacitorPlugin(name = "SharedText")
public class SharePlugin extends Plugin {

    /** Appelé aussi au démarrage, par BridgeActivity. L'événement est gardé jusqu'à ce que la page l'écoute. */
    @Override
    protected void handleOnNewIntent(Intent intent) {
        String text = intent.getStringExtra(Intent.EXTRA_TEXT);
        // Rouverte depuis les applications récentes, l'application reçoit à nouveau l'ancien partage.
        boolean fromHistory = (intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0;
        if (!Intent.ACTION_SEND.equals(intent.getAction()) || text == null || fromHistory) return;
        intent.removeExtra(Intent.EXTRA_TEXT);
        notifyListeners("receive", new JSObject().put("text", text), true);
    }
}
