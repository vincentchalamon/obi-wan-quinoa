package io.github.vincentchalamon.obiwanquinoa;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.IOException;
import java.io.OutputStream;

/** Écrit la sauvegarde là où l'utilisateur le demande, Drive compris : la WebView ne sait pas télécharger un fichier. */
@CapacitorPlugin(name = "BackupFile")
public class BackupPlugin extends Plugin {

    private Uri uri;
    private OutputStream out;

    /** `name` : nom proposé. */
    @PluginMethod
    public void create(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType("application/zip")
            .putExtra(Intent.EXTRA_TITLE, call.getString("name"));
        startActivityForResult(call, intent, "onChosen");
    }

    @ActivityCallback
    private void onChosen(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Intent data = result.getData();
        boolean isChosen = result.getResultCode() == Activity.RESULT_OK && data != null && data.getData() != null;
        if (isChosen) uri = data.getData();
        call.resolve(new JSObject().put("isChosen", isChosen));
    }

    /** `data` : la suite du fichier, en base64. */
    @PluginMethod
    public void write(PluginCall call) {
        try {
            // "wt" : un fichier plus long peut être remplacé.
            if (out == null) out = getContext().getContentResolver().openOutputStream(uri, "wt");
            out.write(Base64.decode(call.getString("data"), Base64.DEFAULT));
            call.resolve();
        } catch (Exception e) {
            call.reject(e.toString(), e);
        }
    }

    @PluginMethod
    public void close(PluginCall call) {
        try {
            out.close();
            out = null;
            call.resolve();
        } catch (Exception e) {
            call.reject(e.toString(), e);
        }
    }

    /** Un fichier incomplet passerait pour une sauvegarde. */
    @PluginMethod
    public void abort(PluginCall call) {
        try {
            if (out != null) out.close();
        } catch (IOException e) {
            // Déjà en échec : il reste à supprimer le fichier.
        }
        out = null;
        try {
            DocumentsContract.deleteDocument(getContext().getContentResolver(), uri);
            call.resolve();
        } catch (Exception e) {
            call.reject(e.toString(), e);
        }
    }
}
