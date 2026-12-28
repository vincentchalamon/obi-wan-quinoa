package io.github.vincentchalamon.obiwanquinoa;

import android.app.ActivityManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Rect;
import android.os.Build;
import android.util.Base64;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.DataInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.DigestInputStream;
import java.security.MessageDigest;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import zxingcpp.BarcodeReader;

/** Reconnaît les produits d'une photo, sur le téléphone. Les modèles sont trop lourds pour l'APK : téléchargés une fois. */
@CapacitorPlugin(name = "Fridge")
public class FridgePlugin extends Plugin {

    /** Une adresse figée, et l'empreinte du fichier : ce qui arrive est exactement ce qui a été essayé. */
    private record Model(String url, long size, String sha256) {}

    /** Origine et licences : src/fridge/README.md. */
    private static final Model FINDER = new Model(
        "https://huggingface.co/onnx-community/dfine_s_obj365-ONNX/resolve/a61e4cdfe4f9d3188a305d91e37dbf38688ffbb8/onnx/model_fp16.onnx",
        21335891,
        "0acee6c44082a997bb3b7a70709bcba893e63f9f8337e9a02d0345a7c0e88c1e"
    );
    private static final Model ENCODER = new Model(
        "https://huggingface.co/onnx-community/siglip2-base-patch16-224-ONNX/resolve/dedd1e35000301332db9d8d769b3c0f9d5af72ad/onnx/vision_model_q4f16.onnx",
        54630849,
        "a0740d409b91ba59c273efa530b238efcf603fd968c7940bf313f071a5de27ed"
    );
    private static final List<Model> MODELS = List.of(FINDER, ENCODER);
    private static final long SIZE = MODELS.stream().mapToLong(Model::size).sum();

    /** Une photo occupe jusqu'à 700 Mo. Un téléphone vendu avec 6 Go en annonce un peu moins. */
    private static final long LEAST_MEMORY = 5_000_000_000L;
    private static final int TIMEOUT = 20_000;
    private static final int BUFFER = 1 << 16;
    /** Les modèles occupent beaucoup de mémoire : ils la rendent une minute après la dernière photo. */
    private static final int KEPT_SECONDS = 60;

    /** Une photo à la fois, jamais sur le fil de l'écran. */
    private final ScheduledExecutorService worker = Executors.newSingleThreadScheduledExecutor();
    private final ExecutorService downloader = Executors.newSingleThreadExecutor();
    private Vision vision;
    private Future<?> release;
    private volatile boolean isStopped;

    /** `size` : ce qu'il y a à télécharger en tout, en octets. */
    @PluginMethod
    public void getStatus(PluginCall call) {
        boolean isReady = MODELS.stream().allMatch(model -> getFile(model).exists());
        call.resolve(new JSObject().put("isAvailable", isAvailable()).put("isReady", isReady).put("size", SIZE));
    }

    private boolean isAvailable() {
        ActivityManager.MemoryInfo memory = new ActivityManager.MemoryInfo();
        getContext().getSystemService(ActivityManager.class).getMemoryInfo(memory);
        // L'application n'embarque le moteur que pour les processeurs ARM 64 bits.
        return Build.SUPPORTED_ABIS[0].equals("arm64-v8a") && memory.totalMem >= LEAST_MEMORY;
    }

    /** Pas dans la sauvegarde du téléphone : ils se retéléchargent. */
    private File getFile(Model model) {
        return new File(getContext().getNoBackupFilesDir(), "fridge/" + model.sha256 + ".onnx");
    }

    /** Reprend où le téléchargement s'est arrêté. Échecs : OFFLINE, FULL, FAILED, ou STOPPED si on l'a demandé. */
    @PluginMethod
    public void download(PluginCall call) {
        isStopped = false;
        downloader.execute(() -> {
            try {
                long done = 0;
                for (Model model : MODELS) {
                    if (!getFile(model).exists()) download(model, done);
                    done += model.size;
                }
                call.resolve();
            } catch (DownloadException e) {
                call.reject(e.getMessage(), e.getMessage());
            } catch (Exception e) {
                call.reject(e.toString(), "FAILED", e);
            }
        });
    }

    @PluginMethod
    public void stop(PluginCall call) {
        isStopped = true;
        call.resolve();
    }

    private static final class DownloadException extends Exception {

        DownloadException(String code) {
            super(code);
        }
    }

    private void download(Model model, long before) throws Exception {
        File file = getFile(model);
        File part = new File(file.getPath() + ".part");
        file.getParentFile().mkdirs();
        if (file.getParentFile().getUsableSpace() < model.size - part.length()) throw new DownloadException("FULL");
        try {
            if (part.length() < model.size) fetch(model, part, before);
        } catch (IOException e) {
            throw new DownloadException("OFFLINE");
        }
        if (!hash(part).equals(model.sha256)) {
            part.delete();
            throw new DownloadException("FAILED");
        }
        part.renameTo(file);
    }

    private static String hash(File file) throws Exception {
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        try (InputStream in = new DigestInputStream(new FileInputStream(file), digest)) {
            byte[] buffer = new byte[BUFFER];
            while (in.read(buffer) != -1);
        }
        StringBuilder text = new StringBuilder();
        for (byte value : digest.digest()) text.append(String.format("%02x", value));
        return text.toString();
    }

    private void fetch(Model model, File part, long before) throws IOException, DownloadException {
        HttpURLConnection connection = (HttpURLConnection) new URL(model.url).openConnection();
        connection.setConnectTimeout(TIMEOUT);
        connection.setReadTimeout(TIMEOUT);
        if (part.length() > 0) connection.setRequestProperty("Range", "bytes=" + part.length() + "-");
        try {
            int status = connection.getResponseCode();
            if (status != HttpURLConnection.HTTP_OK && status != HttpURLConnection.HTTP_PARTIAL) {
                throw new DownloadException("FAILED");
            }
            boolean isResumed = status == HttpURLConnection.HTTP_PARTIAL;
            long done = isResumed ? part.length() : 0;
            try (InputStream in = connection.getInputStream(); OutputStream out = new FileOutputStream(part, isResumed)) {
                byte[] buffer = new byte[BUFFER];
                long percent = -1;
                int count;
                while ((count = in.read(buffer)) != -1) {
                    if (isStopped) throw new DownloadException("STOPPED");
                    out.write(buffer, 0, count);
                    done += count;
                    if (percent == (100 * (before + done)) / SIZE) continue;
                    percent = (100 * (before + done)) / SIZE;
                    notifyListeners("download", new JSObject().put("percent", percent));
                }
            }
        } finally {
            connection.disconnect();
        }
    }

    /** L'option est désactivée : la place est rendue. */
    @PluginMethod
    public void clear(PluginCall call) {
        isStopped = true;
        downloader.execute(() -> {
            File[] files = new File(getContext().getNoBackupFilesDir(), "fridge").listFiles();
            if (files != null) for (File file : files) file.delete();
            call.resolve();
        });
    }

    /**
     * `image` : un JPEG en base64. `isWhole` : la photo ne montre qu'un produit. `finder`, `reader`, `characters` : les
     * adresses, dans l'application, de ce qui lit déjà les recettes en photo.
     */
    @PluginMethod
    public void look(PluginCall call) {
        worker.execute(() -> {
            if (release != null) release.cancel(false);
            try {
                call.resolve(new JSObject().put("foods", look(call, load(call))));
            } catch (Throwable e) {
                // Mémoire pleine comprise : l'application continue sans cette photo.
                call.reject(e.toString(), "FAILED");
            }
            release = worker.schedule(this::release, KEPT_SECONDS, TimeUnit.SECONDS);
        });
    }

    private Vision load(PluginCall call) throws Exception {
        if (vision == null) {
            String characters = new String(readAsset(call.getString("characters")), StandardCharsets.UTF_8);
            vision = new Vision(
                getFile(FINDER).getPath(),
                getFile(ENCODER).getPath(),
                readAsset(call.getString("finder")),
                readAsset(call.getString("reader")),
                characters.split("\n")
            );
        }
        return vision;
    }

    private byte[] readAsset(String path) throws IOException {
        try (DataInputStream in = new DataInputStream(getContext().getAssets().open("public" + path))) {
            byte[] bytes = new byte[in.available()];
            in.readFully(bytes);
            return bytes;
        }
    }

    private JSArray look(PluginCall call, Vision vision) throws Exception {
        byte[] bytes = Base64.decode(call.getString("image"), Base64.DEFAULT);
        Bitmap bitmap = BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
        int width = bitmap.getWidth();
        int height = bitmap.getHeight();
        int[] pixels = new int[width * height];
        bitmap.getPixels(pixels, 0, width, 0, 0, width, height);
        Vision.Image image = new Vision.Image(pixels, width, height);

        List<Vision.Box> boxes = call.getBoolean("isWhole", false)
            ? List.of(Vision.whole(image))
            : vision.findProducts(image);
        JSArray foods = new JSArray();
        for (Vision.Box box : boxes) {
            notifyListeners("look", new JSObject().put("food", foods.length() + 1).put("foods", boxes.size()));
            foods.put(describe(vision, box, Vision.crop(image, box)));
        }
        return foods;
    }

    private static JSObject describe(Vision vision, Vision.Box box, Vision.Image product) throws Exception {
        JSArray vector = new JSArray();
        for (float value : vision.describe(product)) vector.put(value);
        JSArray lines = new JSArray();
        for (Vision.Line line : vision.read(product)) {
            lines.put(new JSObject().put("text", line.text()).put("height", line.height()));
        }
        JSArray codes = new JSArray();
        boolean hasBadCode = false;
        Bitmap picture = Bitmap.createBitmap(product.pixels(), product.width(), product.height(), Bitmap.Config.ARGB_8888);
        // Un code illisible en grand se lit souvent en plus petit.
        for (float scale : new float[] { 1, .75f, .5f }) {
            int width = Math.max(1, Math.round(product.width() * scale));
            int height = Math.max(1, Math.round(product.height() * scale));
            Bitmap scaled = Bitmap.createScaledBitmap(picture, width, height, true);
            for (BarcodeReader.Result code : createBarcodeReader().read(scaled, new Rect(0, 0, width, height), 0)) {
                // En petit, un dessin passe pour un code illisible.
                if (code.getError() != null) hasBadCode |= scale == 1;
                else if (code.getText() != null && code.getText().matches("\\d{8,14}")) codes.put(code.getText());
            }
            if (codes.length() > 0) break;
        }
        Vision.Quality quality = Vision.measure(product);
        return new JSObject()
            .put("box", new JSArray(new int[] { box.x(), box.y(), box.width(), box.height() }))
            .put("vector", vector)
            .put("lines", lines)
            .put("codes", codes)
            .put("hasBadCode", hasBadCode && codes.length() == 0)
            .put("light", quality.light())
            .put("sharpness", quality.sharpness());
    }

    private static BarcodeReader createBarcodeReader() {
        BarcodeReader reader = new BarcodeReader();
        // Ceux des produits alimentaires. Les autres se "trouvent" dans un dessin.
        reader.getOptions().setFormats(Set.of(BarcodeReader.Format.EAN_13, BarcodeReader.Format.EAN_8, BarcodeReader.Format.UPC_A));
        reader.getOptions().setTryHarder(true);
        reader.getOptions().setTryRotate(true);
        reader.getOptions().setTryDownscale(true);
        reader.getOptions().setReturnErrors(true);
        return reader;
    }

    private void release() {
        try {
            if (vision != null) vision.close();
        } catch (Exception e) {
            // Rien à faire : la mémoire est rendue à la fermeture de l'application.
        }
        vision = null;
    }

    @Override
    protected void handleOnDestroy() {
        isStopped = true;
        downloader.shutdown();
        worker.execute(this::release);
        worker.shutdown();
    }
}
