package com.classroom.wheeloffortune;

import android.app.Presentation;
import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.view.Display;
import android.view.ViewGroup;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import com.getcapacitor.WebViewLocalServer;

import org.json.JSONObject;

import java.util.ArrayDeque;

/**
 * Renders the TV (presenter) view of the app on an external display such as an HDMI TV or a cast
 * target. The WebView loads the same Capacitor bundle as the host app, in TV mode, and relays
 * presenter-sync envelopes in both directions through a native JavaScript bridge.
 */
public class TvPresentation extends Presentation {

    /** Receives raw envelope JSON posted by the TV WebView. */
    public interface TvMessageListener {
        void onMessageFromTv(String jsonPayload);
    }

    private static final String TAG = "WheelOfFortune";
    private static final String BRIDGE_NAME = "__ANDROID_PRESENTER_BRIDGE__";
    private static final String BACKGROUND_COLOR = "#020617";
    private static final String TV_VIEW_QUERY = "view=tv";
    /** Bounded backlog so a slow TV WebView can never grow the queue without limit. */
    private static final int MAX_PENDING_MESSAGES = 50;
    private static final String TV_READY_HANDSHAKE = "TV_READY";
    private static final String TV_HELLO_HANDSHAKE = "TV_HELLO";

    private final String tvUrl;
    private final WebViewLocalServer localServer;
    private final TvMessageListener messageListener;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    /** Envelopes that arrived before the TV page could receive them (FIFO). */
    private final ArrayDeque<String> pendingMessages = new ArrayDeque<>();

    private volatile boolean pageReady = false;
    private WebView webView;

    public TvPresentation(
        Context outerContext,
        Display display,
        String tvUrl,
        WebViewLocalServer localServer,
        TvMessageListener messageListener
    ) {
        super(outerContext, display);
        this.tvUrl = ensureTvViewUrl(tvUrl);
        this.localServer = localServer;
        this.messageListener = messageListener;
    }

    /** The TV stage only renders the pure Phaser screen when the URL carries ?view=tv. */
    private static String ensureTvViewUrl(String url) {
        String base = (url == null || url.isEmpty()) ? "https://localhost/" : url;
        if (base.contains(TV_VIEW_QUERY)) {
            return base;
        }
        String separator = base.contains("?") ? "&" : "?";
        return base + separator + TV_VIEW_QUERY;
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        int backgroundColor = Color.parseColor(BACKGROUND_COLOR);

        FrameLayout root = new FrameLayout(getContext());
        root.setBackgroundColor(backgroundColor);

        webView = new WebView(getContext());
        webView.setBackgroundColor(backgroundColor);
        webView.setLayoutParams(
            new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
        );

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        // The TV page is served exclusively through the Capacitor local server.
        settings.setAllowFileAccess(false);

        webView.addJavascriptInterface(new TvBridgeInterface(), BRIDGE_NAME);

        webView.setWebViewClient(
            new WebViewClient() {
                @Override
                public void onPageStarted(WebView view, String url, Bitmap favicon) {
                    pageReady = false;
                    super.onPageStarted(view, url, favicon);
                }

                @Override
                public void onPageFinished(WebView view, String url) {
                    super.onPageFinished(view, url);
                    // B6: everything the host sent while the TV was booting lands now.
                    pageReady = true;
                    flushPendingMessages();
                }

                @Override
                public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                    if (localServer != null) {
                        WebResourceResponse response = localServer.shouldInterceptRequest(request);
                        if (response != null) {
                            return response;
                        }
                    }
                    return super.shouldInterceptRequest(view, request);
                }
            }
        );

        root.addView(webView);
        setContentView(root, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        webView.loadUrl(this.tvUrl);
        // Secondary-display WebViews stay throttled on physical TVs unless resumed explicitly.
        webView.onResume();
        webView.resumeTimers();
    }

    /** Pushes a host envelope into the TV WebView, mirroring the PeerJS transport used on the web. */
    public void deliverMessageFromHost(String rawJson) {
        if (rawJson == null || rawJson.isEmpty()) {
            return;
        }

        final WebView target = webView;
        if (target == null) {
            // Nothing to deliver to: drop instead of buffering for a dead WebView.
            return;
        }

        target.post(() -> deliverOnUiThread(rawJson));
    }

    /** Runs on the UI thread; queues the envelope until the TV page reports itself ready. */
    private void deliverOnUiThread(String rawJson) {
        WebView target = webView;
        if (target == null) {
            return;
        }

        if (!pageReady) {
            if (pendingMessages.size() >= MAX_PENDING_MESSAGES) {
                pendingMessages.pollFirst();
            }
            pendingMessages.addLast(rawJson);
            return;
        }

        evaluatePresenterMessage(target, rawJson);
    }

    /** Drains the backlog in FIFO order once the TV page can receive messages. */
    private void flushPendingMessages() {
        WebView target = webView;
        if (target == null || !pageReady) {
            return;
        }

        while (!pendingMessages.isEmpty()) {
            String queued = pendingMessages.pollFirst();
            if (queued != null) {
                evaluatePresenterMessage(target, queued);
            }
        }
    }

    private void evaluatePresenterMessage(WebView target, String rawJson) {
        final String script =
            "if (window.__onAndroidPresenterMessage) { window.__onAndroidPresenterMessage(" +
            JSONObject.quote(rawJson) +
            "); }";

        try {
            target.evaluateJavascript(script, null);
        } catch (Exception e) {
            Log.w(TAG, "Failed to deliver message to the TV web view", e);
        }
    }

    /** Marks the TV page ready and releases any envelopes buffered while it booted. */
    private void markPageReadyAndFlush() {
        mainHandler.post(() -> {
            if (webView == null) {
                return;
            }
            pageReady = true;
            flushPendingMessages();
        });
    }

    /** Pauses the TV WebView so it stops rendering and running timers while the host is paused. */
    public void pauseWebView() {
        if (webView == null) {
            return;
        }
        webView.onPause();
        webView.pauseTimers();
    }

    /** Resumes the TV WebView after the host activity comes back to the foreground. */
    public void resumeWebView() {
        if (webView == null) {
            return;
        }
        webView.onResume();
        webView.resumeTimers();
    }

    @Override
    protected void onStop() {
        pageReady = false;
        pendingMessages.clear();

        WebView target = webView;
        webView = null;
        if (target != null) {
            try {
                target.removeJavascriptInterface(BRIDGE_NAME);
                target.setWebViewClient(new WebViewClient());
                target.destroy();
            } catch (Exception e) {
                Log.w(TAG, "Unable to release the TV web view", e);
            }
        }

        super.onStop();
    }

    private class TvBridgeInterface {

        @JavascriptInterface
        public void postMessage(String jsonPayload) {
            if (jsonPayload != null
                && (jsonPayload.contains(TV_READY_HANDSHAKE) || jsonPayload.contains(TV_HELLO_HANDSHAKE))) {
                // The TV stage just mounted: flush anything queued while it loaded.
                markPageReadyAndFlush();
            }

            if (messageListener != null) {
                messageListener.onMessageFromTv(jsonPayload);
            }
        }

        @JavascriptInterface
        public boolean isExternalDisplayConnected() {
            return true;
        }
    }
}
