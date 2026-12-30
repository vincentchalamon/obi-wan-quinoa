package io.github.vincentchalamon.obiwanquinoa;

import android.annotation.SuppressLint;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.net.Uri;
import android.util.Base64;
import android.view.View;
import android.view.ViewGroup;
import android.view.animation.PathInterpolator;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.coordinatorlayout.widget.CoordinatorLayout;
import androidx.webkit.ProfileStore;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import org.json.JSONException;

/**
 * Une page web posée sur l'application, au-dessus de la barre dessinée par `WebWindow.tsx`. C'est une WebView à part :
 * les sites n'ont aucun accès à l'application.
 */
@CapacitorPlugin(name = "WebPage")
public class WebPagePlugin extends Plugin {

    /** Ce que `structured.ts` sait lire, et rien d'autre : une page entière pèse jusqu'à 2 Mo. */
    private static final String READ =
        "document.readyState === 'loading' ? null : { url: location.href, html: [...document.querySelectorAll(" +
        "'script[type*=\"ld+json\"], meta[property=\"og:image\"], meta[name=\"og:image\"]'" +
        ")].map((tag) => tag.outerHTML).join('') }";

    /** Une publicité peut charger sans fin : passé ce délai, la page affichée est lue comme elle est. */
    private static final int PATIENCE = 5000;

    private WebView page;
    private String address;
    private boolean isShown;
    private boolean hasFailed;

    /** `x`, `y`, `width`, `height` : sa place, en pixels CSS. `url` : la première page, ignorée ensuite. */
    @PluginMethod
    public void show(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (page == null) open(call.getString("url"));
            float density = getContext().getResources().getDisplayMetrics().density;
            View app = getBridge().getWebView();
            CoordinatorLayout.LayoutParams place = new CoordinatorLayout.LayoutParams(
                Math.round(call.getFloat("width") * density),
                Math.round(call.getFloat("height") * density)
            );
            place.leftMargin = Math.round(call.getFloat("x") * density) + app.getPaddingLeft();
            place.topMargin = Math.round(call.getFloat("y") * density) + app.getPaddingTop();
            page.setLayoutParams(place);
            isShown = true;
            page.onResume();
            update();
            call.resolve();
        });
    }

    /** Son image : elle glisse avec l'application, ce que la page elle-même ne sait pas faire. */
    @PluginMethod
    public void capture(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            JSObject result = new JSObject();
            if (page != null && page.getWidth() > 0 && page.getHeight() > 0) {
                Bitmap bitmap = Bitmap.createBitmap(page.getWidth() / 2, page.getHeight() / 2, Bitmap.Config.RGB_565);
                Canvas canvas = new Canvas(bitmap);
                canvas.scale(0.5f, 0.5f);
                canvas.translate(-page.getScrollX(), -page.getScrollY());
                page.draw(canvas);
                ByteArrayOutputStream bytes = new ByteArrayOutputStream();
                bitmap.compress(Bitmap.CompressFormat.JPEG, 70, bytes);
                String data = Base64.encodeToString(bytes.toByteArray(), Base64.NO_WRAP);
                result.put("image", "data:image/jpeg;base64," + data);
            }
            call.resolve(result);
        });
    }

    /** Une autre page de l'application prend sa place. Elle reste où elle en était. */
    @PluginMethod
    public void hide(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            isShown = false;
            if (page != null) {
                page.onPause();
                update();
            }
            call.resolve();
        });
    }

    /** `done` : faux s'il n'y a pas de page précédente. */
    @PluginMethod
    public void back(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            boolean done = page != null && page.canGoBack();
            if (done) page.goBack();
            call.resolve(new JSObject().put("done", done));
        });
    }

    @PluginMethod
    public void reload(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (page != null) page.reload();
            call.resolve();
        });
    }

    /** `duration` : elle repart à droite, avec sa barre. Même courbe que `--ease-page`. */
    @PluginMethod
    public void close(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            WebView closed = page;
            page = null;
            if (closed != null) {
                closed.animate()
                    .translationX(closed.getWidth())
                    .setDuration(call.getInt("duration", 0))
                    .setInterpolator(new PathInterpolator(0.25f, 0.8f, 0.3f, 1f))
                    .withEndAction(() -> remove(closed));
            }
            call.resolve();
        });
    }

    @Override
    protected void handleOnPause() {
        if (page != null) page.onPause();
    }

    @Override
    protected void handleOnResume() {
        if (page != null && isShown) page.onResume();
    }

    @Override
    protected void handleOnDestroy() {
        if (page != null) remove(page);
        page = null;
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void open(String url) {
        page = new WebView(getContext());
        // Cookies et données des sites, à part : `res/xml/backup*.xml` les écarte de la sauvegarde, limitée à 25 Mo.
        if (WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE)) {
            ProfileStore.getInstance().getOrCreateProfile("web");
            WebViewCompat.setProfile(page, "web");
        }
        page.getSettings().setJavaScriptEnabled(true);
        page.getSettings().setDomStorageEnabled(true);
        page.setWebViewClient(new Client());
        // Rien à montrer encore : le fond de l'application, clair ou sombre, plutôt qu'un éclair blanc.
        page.setBackgroundColor(Color.TRANSPARENT);
        ((ViewGroup) getBridge().getWebView().getParent()).addView(page);
        address = url;
        page.loadUrl(url);
    }

    private void remove(WebView closed) {
        ((ViewGroup) closed.getParent()).removeView(closed);
        closed.destroy();
    }

    /** En cas d'échec, l'application dit elle-même quoi faire. */
    private void update() {
        page.setVisibility(isShown && !hasFailed ? View.VISIBLE : View.INVISIBLE);
    }

    private void start(WebView view, String url) {
        address = url;
        notifyListeners("start", new JSObject().put("url", url));
        view.postDelayed(() -> {
            if (url.equals(address)) read(view, true);
        }, PATIENCE);
    }

    /** `isLast` : la page ne changera plus. */
    private void read(WebView view, boolean isLast) {
        if (view != page || hasFailed) return;
        view.evaluateJavascript(READ, (json) -> {
            if (view != page || hasFailed) return;
            if ("null".equals(json)) {
                view.postDelayed(() -> read(view, isLast), 150);
                return;
            }
            try {
                notifyListeners("read", new JSObject(json).put("isLast", isLast));
            } catch (JSONException error) {
                notifyListeners("read", new JSObject().put("url", view.getUrl()).put("html", "").put("isLast", true));
            }
        });
    }

    private class Client extends WebViewClient {

        /** "intent:", "market:" : une page n'ouvre pas une autre application. */
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            // Android refuse une page sans chiffrement.
            if ("http".equals(url.getScheme())) view.loadUrl(url.buildUpon().scheme("https").build().toString());
            if (!"https".equals(url.getScheme())) return true;
            // Dès l'appui : le site peut mettre plus d'une seconde à répondre.
            if (view == page && request.isForMainFrame()) start(view, url.toString());
            return false;
        }

        @Override
        public void onPageStarted(WebView view, String url, Bitmap icon) {
            if (view != page) return;
            hasFailed = false;
            start(view, url);
        }

        /** La page précédente n'est plus là : la nouvelle peut être lue. */
        @Override
        public void onPageCommitVisible(WebView view, String url) {
            if (view != page) return;
            view.setBackgroundColor(Color.WHITE);
            update();
            read(view, false);
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            read(view, true);
        }

        /** Certains sites changent d'adresse sans changer de page. */
        @Override
        public void doUpdateVisitedHistory(WebView view, String url, boolean isReload) {
            if (view != page || url.split("#")[0].equals(address.split("#")[0])) return;
            start(view, url);
            view.postDelayed(() -> read(view, true), 1000);
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            if (view != page || !request.isForMainFrame()) return;
            hasFailed = true;
            update();
            notifyListeners("fail", new JSObject());
        }
    }
}
