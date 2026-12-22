package com.classroom.wheeloffortune;

import android.app.Presentation;
import android.content.Context;
import android.graphics.Color;
import android.os.Bundle;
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

    private final String tvUrl;
    private final WebViewLocalServer localServer;
    private final TvMessageListener messageListener;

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
        settings.setAllowFileAccess(true);

        webView.addJavascriptInterface(new TvBridgeInterface(), BRIDGE_NAME);

        webView.setWebViewClient(
            new WebViewClient() {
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
    }

    /** Pushes a host envelope into the TV WebView, mirroring the PeerJS transport used on the web. */
    public void deliverMessageFromHost(String rawJson) {
        final WebView target = webView;
        if (target == null) {
            return;
        }

        final String script =
            "if (window.__onAndroidPresenterMessage) { window.__onAndroidPresenterMessage(" +
            JSONObject.quote(rawJson) +
            "); }";

        target.post(() -> {
            try {
                target.evaluateJavascript(script, null);
            } catch (Exception e) {
                Log.w(TAG, "Failed to deliver message to the TV web view", e);
            }
        });
    }

    @Override
    protected void onStop() {
        if (webView != null) {
            webView.removeJavascriptInterface(BRIDGE_NAME);
            webView.setWebViewClient(new WebViewClient());
            webView.destroy();
            webView = null;
        }
        super.onStop();
    }

    private class TvBridgeInterface {

        @JavascriptInterface
        public void postMessage(String jsonPayload) {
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
