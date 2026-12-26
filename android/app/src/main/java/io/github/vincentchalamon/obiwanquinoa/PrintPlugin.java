package io.github.vincentchalamon.obiwanquinoa;

import android.print.PrintAttributes;
import android.print.PrintManager;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Ouvre l'aperçu avant impression d'Android, qui propose aussi d'enregistrer un PDF : `window.print()` ne fait rien ici. */
@CapacitorPlugin(name = "Print")
public class PrintPlugin extends Plugin {

    /** `name` : nom proposé pour le fichier. */
    @PluginMethod
    public void print(PluginCall call) {
        String name = call.getString("name");
        PrintAttributes attributes = new PrintAttributes.Builder()
            .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
            .setMinMargins(PrintAttributes.Margins.NO_MARGINS)
            .build();
        getActivity().runOnUiThread(() -> {
            // Le service d'impression n'accepte qu'une activité, pas le contexte de l'application.
            getActivity()
                .getSystemService(PrintManager.class)
                .print(name, getBridge().getWebView().createPrintDocumentAdapter(name), attributes);
            call.resolve();
        });
    }
}
