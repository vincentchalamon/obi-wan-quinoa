package io.github.vincentchalamon.obiwanquinoa;

import android.Manifest;
import android.content.Intent;
import android.os.Bundle;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.List;

/**
 * Écoute une phrase avec le service vocal du téléphone : la WebView n'en a pas.
 * Tout se passe sur le fil principal, imposé par `SpeechRecognizer`.
 */
@CapacitorPlugin(
    name = "Voice",
    permissions = @Permission(alias = "microphone", strings = Manifest.permission.RECORD_AUDIO)
)
public class VoicePlugin extends Plugin {

    /** Écoute en cours, ou en attente de l'autorisation. */
    private PluginCall current;
    private SpeechRecognizer recognizer;
    private String heard;

    @PluginMethod
    public void isAvailable(PluginCall call) {
        call.resolve(new JSObject().put("available", SpeechRecognizer.isRecognitionAvailable(getContext())));
    }

    /** Répond à la fin de la phrase. `text` : vide si rien n'est entendu, absent si l'écoute est annulée. */
    @PluginMethod
    public void listen(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            finish(new JSObject());
            current = call;
            if (getPermissionState("microphone") == PermissionState.GRANTED) start(true);
            else requestPermissionForAlias("microphone", call, "onPermission");
        });
    }

    @PermissionCallback
    private void onPermission(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (call != current) return;
            if (getPermissionState("microphone") == PermissionState.GRANTED) start(true);
            else fail("DENIED");
        });
    }

    /** Arrête d'écouter, et garde ce qui a été dit. */
    @PluginMethod
    public void stop(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (recognizer != null) recognizer.stopListening();
            call.resolve();
        });
    }

    @PluginMethod
    public void cancel(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            finish(new JSObject());
            call.resolve();
        });
    }

    /** L'application passe derrière : le micro s'éteint. La demande d'autorisation, elle, n'a encore rien ouvert. */
    @Override
    protected void handleOnPause() {
        if (recognizer != null) finish(new JSObject());
    }

    @Override
    protected void handleOnDestroy() {
        release();
    }

    private void start(boolean offline) {
        release();
        heard = "";
        Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_WEB_SEARCH)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE, "fr-FR")
            .putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
            .putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, offline);
        recognizer = SpeechRecognizer.createSpeechRecognizer(getContext());
        recognizer.setRecognitionListener(new Listener(recognizer, offline));
        recognizer.startListening(intent);
    }

    private void release() {
        if (recognizer == null) return;
        recognizer.destroy();
        recognizer = null;
    }

    private void finish(JSObject result) {
        release();
        if (current != null) current.resolve(result);
        current = null;
    }

    private void fail(String code) {
        release();
        if (current != null) current.reject(code, code);
        current = null;
    }

    private class Listener implements RecognitionListener {

        private final SpeechRecognizer source;
        private final boolean offline;

        Listener(SpeechRecognizer source, boolean offline) {
            this.source = source;
            this.offline = offline;
        }

        @Override
        public void onPartialResults(Bundle results) {
            if (source != recognizer || !read(results)) return;
            notifyListeners("partial", new JSObject().put("text", heard));
        }

        @Override
        public void onResults(Bundle results) {
            if (source != recognizer) return;
            read(results);
            finish(new JSObject().put("text", heard));
        }

        @Override
        public void onError(int error) {
            if (source != recognizer) return;
            boolean silence = error == SpeechRecognizer.ERROR_NO_MATCH || error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT;
            // Certains téléphones finissent par une erreur après avoir compris des mots.
            if (silence || !heard.isEmpty()) finish(new JSObject().put("text", heard));
            else if (error == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS) fail("DENIED");
            // Le français n'est pas installé sur le téléphone : le service vocal passe par Internet.
            else if (offline) start(false);
            else fail("FAILED");
        }

        /** Garde le texte le plus probable. Faux s'il n'y en a pas. */
        private boolean read(Bundle results) {
            List<String> texts = results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
            if (texts == null || texts.isEmpty() || texts.get(0).isEmpty()) return false;
            heard = texts.get(0);
            return true;
        }

        @Override
        public void onReadyForSpeech(Bundle params) {}

        @Override
        public void onBeginningOfSpeech() {}

        @Override
        public void onRmsChanged(float rms) {}

        @Override
        public void onBufferReceived(byte[] buffer) {}

        @Override
        public void onEndOfSpeech() {}

        @Override
        public void onEvent(int type, Bundle params) {}
    }
}
