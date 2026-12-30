package io.github.vincentchalamon.obiwanquinoa;

import android.Manifest;
import android.annotation.SuppressLint;
import android.content.Intent;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.os.Build;
import android.os.Bundle;
import android.os.ParcelFileDescriptor;
import android.speech.RecognitionListener;
import android.speech.RecognitionPart;
import android.speech.RecognitionSupport;
import android.speech.RecognitionSupportCallback;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import androidx.annotation.RequiresApi;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.IOException;
import java.io.OutputStream;
import java.util.List;

/**
 * Écoute une recette entière, silences compris, sans que la voix quitte le téléphone. L'application enregistre
 * elle-même et passe le son au service vocal : c'est elle qui décide de la fin, pas un silence.
 */
@CapacitorPlugin(
    name = "Dictation",
    permissions = @Permission(alias = "microphone", strings = Manifest.permission.RECORD_AUDIO)
)
public class DictationPlugin extends Plugin {

    private static final int RATE = 16000;

    private PluginCall current;
    private SpeechRecognizer recognizer;
    private Feed feed;
    /** Avant une reprise, un silence, en millisecondes. La page ajoute le même. */
    private static final int SILENCE = 1500;

    /** Une reprise continue la même dictée : ses mots viennent après `offset`, en millisecondes. */
    private long offset;
    private long total;

    /** Il faut le moment de chaque mot (Android 14), et le français sur le téléphone. */
    @PluginMethod
    public void isAvailable(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.UPSIDE_DOWN_CAKE || !SpeechRecognizer.isOnDeviceRecognitionAvailable(getContext())) {
            call.resolve(new JSObject().put("available", false));
            return;
        }
        getActivity().runOnUiThread(() -> {
            SpeechRecognizer asked = SpeechRecognizer.createOnDeviceSpeechRecognizer(getContext());
            asked.checkRecognitionSupport(createIntent(), getContext().getMainExecutor(), new RecognitionSupportCallback() {
                @Override
                public void onSupportResult(RecognitionSupport support) {
                    call.resolve(new JSObject().put("available", support.getInstalledOnDeviceLanguages().contains("fr-FR")));
                    asked.destroy();
                }

                @Override
                public void onError(int error) {
                    call.resolve(new JSObject().put("available", false));
                    asked.destroy();
                }
            });
        });
    }

    /** Répond quand l'écoute est finie. */
    @PluginMethod
    public void start(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            end();
            current = call;
            total = call.getBoolean("resumes", false) ? total + SILENCE : 0;
            if (getPermissionState("microphone") == PermissionState.GRANTED) open(true);
            else requestPermissionForAlias("microphone", call, "onPermission");
        });
    }

    @PermissionCallback
    private void onPermission(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (call != current) return;
            if (getPermissionState("microphone") == PermissionState.GRANTED) open(true);
            else fail("DENIED");
        });
    }

    /** Éteint le micro. Les derniers mots arrivent encore. */
    @PluginMethod
    public void stop(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (feed != null) feed.isOpen = false;
            call.resolve();
        });
    }

    @PluginMethod
    public void cancel(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            end();
            call.resolve();
        });
    }

    /** L'application passe derrière : le micro s'éteint, ce qui est dit reste. */
    @Override
    protected void handleOnPause() {
        if (feed != null) feed.isOpen = false;
    }

    @Override
    protected void handleOnDestroy() {
        release();
    }

    @RequiresApi(Build.VERSION_CODES.TIRAMISU)
    private static Intent createIntent() {
        return new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE, "fr-FR")
            .putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
            .putExtra(RecognizerIntent.EXTRA_ENABLE_FORMATTING, RecognizerIntent.FORMATTING_OPTIMIZE_QUALITY)
            .putExtra(RecognizerIntent.EXTRA_SEGMENTED_SESSION, RecognizerIntent.EXTRA_AUDIO_SOURCE);
    }

    @RequiresApi(Build.VERSION_CODES.UPSIDE_DOWN_CAKE)
    private void open(boolean canRetry) {
        release();
        try {
            ParcelFileDescriptor[] pipe = ParcelFileDescriptor.createPipe();
            offset = total;
            feed = new Feed(pipe[0], pipe[1]);
            Intent intent = createIntent()
                .putExtra(RecognizerIntent.EXTRA_REQUEST_WORD_TIMING, true)
                .putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE, pipe[0])
                .putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_CHANNEL_COUNT, 1)
                .putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_ENCODING, AudioFormat.ENCODING_PCM_16BIT)
                .putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_SAMPLING_RATE, RATE);
            recognizer = SpeechRecognizer.createOnDeviceSpeechRecognizer(getContext());
            recognizer.setRecognitionListener(new Listener(recognizer, canRetry));
            recognizer.startListening(intent);
        } catch (IOException error) {
            fail("FAILED");
        }
    }

    private void release() {
        if (feed != null) {
            feed.isOpen = false;
            total = offset + feed.sent;
            close(feed.from);
            // Une fois lancé, il ferme son côté lui-même.
            if (feed.getState() == Thread.State.NEW) close(feed.to);
        }
        feed = null;
        if (recognizer != null) recognizer.destroy();
        recognizer = null;
    }

    private static void close(ParcelFileDescriptor side) {
        try {
            side.close();
        } catch (IOException ignored) {}
    }

    private void end() {
        release();
        if (current != null) current.resolve();
        current = null;
    }

    private void fail(String code) {
        release();
        if (current != null) current.reject(code, code);
        current = null;
    }

    /** Du micro au service vocal. Rien n'est gardé. */
    private class Feed extends Thread {

        volatile boolean isOpen = true;
        volatile long sent;
        private final ParcelFileDescriptor from;
        private final ParcelFileDescriptor to;

        Feed(ParcelFileDescriptor from, ParcelFileDescriptor to) {
            this.from = from;
            this.to = to;
        }

        private void measure(byte[] part, int read) {
            double sum = 0;
            for (int at = 0; at + 1 < read; at += 2) {
                double value = (short) ((part[at] & 0xff) | (part[at + 1] << 8));
                sum += value * value;
            }
            sent += read / 32;
            notifyListeners("level", new JSObject().put("level", Math.sqrt(sum / Math.max(1, read / 2))));
        }

        @Override
        @SuppressLint("MissingPermission")
        public void run() {
            byte[] part = new byte[RATE / 5];
            AudioRecord microphone = null;
            try (OutputStream out = new ParcelFileDescriptor.AutoCloseOutputStream(to)) {
                int size = Math.max(RATE, AudioRecord.getMinBufferSize(RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT));
                microphone = new AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, size);
                microphone.startRecording();
                while (isOpen) {
                    int read = microphone.read(part, 0, part.length);
                    if (read <= 0) break;
                    out.write(part, 0, read);
                    measure(part, read);
                }
            } catch (IOException ignored) {
                // Le service vocal a fermé : son erreur arrive de son côté.
            } catch (IllegalStateException error) {
                // Le micro est pris, par un appel par exemple.
                getActivity().runOnUiThread(() -> {
                    if (feed == this) fail("FAILED");
                });
            } finally {
                if (microphone != null) microphone.release();
            }
        }
    }

    @RequiresApi(Build.VERSION_CODES.UPSIDE_DOWN_CAKE)
    private class Listener implements RecognitionListener {

        private final SpeechRecognizer source;
        private boolean canRetry;

        Listener(SpeechRecognizer source, boolean canRetry) {
            this.source = source;
            this.canRetry = canRetry;
        }

        @Override
        public void onReadyForSpeech(Bundle params) {
            if (source == recognizer && feed.getState() == Thread.State.NEW) feed.start();
        }

        @Override
        public void onPartialResults(Bundle results) {
            if (source != recognizer) return;
            List<String> texts = results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
            if (texts == null || texts.isEmpty()) return;
            canRetry = false;
            notifyListeners("partial", new JSObject().put("text", texts.get(0)).put("at", offset + feed.sent - 400));
        }

        @Override
        public void onSegmentResults(Bundle results) {
            if (source != recognizer) return;
            List<RecognitionPart> parts = results.getParcelableArrayList(SpeechRecognizer.RECOGNITION_PARTS, RecognitionPart.class);
            JSArray words = new JSArray();
            if (parts != null) for (RecognitionPart part : parts) {
                String text = part.getFormattedText() == null ? part.getRawText() : part.getFormattedText();
                words.put(new JSObject().put("text", text).put("at", offset + part.getTimestampMillis()));
            }
            canRetry = false;
            notifyListeners("segment", new JSObject().put("words", words));
        }

        @Override
        public void onEndOfSegmentedSession() {
            if (source == recognizer) end();
        }

        @Override
        public void onError(int error) {
            if (source != recognizer) return;
            // Le service vocal dormait : la seconde fois, il répond.
            if (canRetry) open(false);
            else if (error == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS) fail("DENIED");
            else if (error == SpeechRecognizer.ERROR_NO_MATCH || error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT) end();
            else fail("FAILED");
        }

        @Override
        public void onResults(Bundle results) {}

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
