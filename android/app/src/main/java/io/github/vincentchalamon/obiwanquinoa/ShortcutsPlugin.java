package io.github.vincentchalamon.obiwanquinoa;

import android.content.Intent;
import android.net.Uri;
import android.webkit.WebChromeClient.FileChooserParams;
import androidx.core.content.pm.ShortcutInfoCompat;
import androidx.core.content.pm.ShortcutManagerCompat;
import androidx.core.graphics.drawable.IconCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.ArrayList;
import java.util.List;

/** Raccourcis de l'icône : un appui long sur l'écran d'accueil d'Android. */
@CapacitorPlugin(name = "Shortcuts")
public class ShortcutsPlugin extends Plugin {

    static final String EXTRA = "shortcut";

    /** Posés à chaque démarrage : la dictée n'existe pas sur tous les téléphones, et peut arriver plus tard. */
    @PluginMethod
    public void publish(PluginCall call) {
        List<ShortcutInfoCompat> shortcuts = new ArrayList<>();
        shortcuts.add(create("SHOPPING", R.string.shortcut_shopping, R.drawable.ic_shortcut_shopping, 0));
        shortcuts.add(create("PHOTO", R.string.shortcut_photo, R.drawable.ic_shortcut_photo, 1));
        shortcuts.add(create("FILE", R.string.shortcut_file, R.drawable.ic_shortcut_file, 2));
        if (call.getBoolean("hasDictation", false)) {
            shortcuts.add(create("DICTATION", R.string.shortcut_dictation, R.drawable.ic_shortcut_dictation, 3));
        }
        ShortcutManagerCompat.setDynamicShortcuts(getContext(), shortcuts);
        call.resolve();
    }

    private ShortcutInfoCompat create(String id, int label, int icon, int rank) {
        Intent intent = new Intent(getContext(), MainActivity.class).setAction(Intent.ACTION_VIEW).putExtra(EXTRA, id);
        return new ShortcutInfoCompat.Builder(getContext(), id)
            .setShortLabel(getContext().getString(label))
            .setIcon(IconCompat.createWithResource(getContext(), icon))
            .setIntent(intent)
            .setRank(rank)
            .build();
    }

    /** Appelé aussi au démarrage, par BridgeActivity. L'événement est gardé jusqu'à ce que la page l'écoute. */
    @Override
    protected void handleOnNewIntent(Intent intent) {
        String id = intent.getStringExtra(EXTRA);
        // Rouverte depuis les applications récentes, l'application reçoit à nouveau l'ancien raccourci.
        boolean fromHistory = (intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0;
        if (id == null || fromHistory) return;
        intent.removeExtra(EXTRA);
        notifyListeners("launch", new JSObject().put("id", id), true);
    }

    /**
     * Ouvre l'appareil photo ou le choix d'un fichier, comme un champ de la page. La page ne peut pas le faire elle-même :
     * il lui faut un appui de l'utilisateur, et le raccourci n'en est pas un pour elle.
     */
    @PluginMethod
    public void pick(PluginCall call) {
        boolean isCamera = call.getBoolean("isCamera", false);
        getActivity().runOnUiThread(() ->
            getBridge()
                .getWebView()
                .getWebChromeClient()
                .onShowFileChooser(getBridge().getWebView(), (uris) -> answer(call, uris), new Picker(isCamera))
        );
    }

    /** Rien de choisi : une liste vide. */
    private void answer(PluginCall call, Uri[] uris) {
        JSArray files = new JSArray();
        if (uris != null) {
            for (Uri uri : uris) {
                files.put(new JSObject().put("uri", uri.toString()).put("type", getContext().getContentResolver().getType(uri)));
            }
        }
        call.resolve(new JSObject().put("files", files));
    }

    /** Les mêmes réponses que les champs de `ImportButton.tsx`. */
    private static class Picker extends FileChooserParams {

        private final boolean isCamera;

        Picker(boolean isCamera) {
            this.isCamera = isCamera;
        }

        @Override
        public int getMode() {
            return isCamera ? MODE_OPEN : MODE_OPEN_MULTIPLE;
        }

        @Override
        public String[] getAcceptTypes() {
            return isCamera ? new String[] { "image/*" } : new String[] { "image/*", "application/pdf" };
        }

        @Override
        public boolean isCaptureEnabled() {
            return isCamera;
        }

        @Override
        public CharSequence getTitle() {
            return null;
        }

        @Override
        public String getFilenameHint() {
            return null;
        }

        @Override
        public Intent createIntent() {
            return new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
        }
    }
}
