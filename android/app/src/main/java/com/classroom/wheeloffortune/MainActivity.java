package com.classroom.wheeloffortune;

import android.content.Context;
import android.hardware.display.DisplayManager;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.view.Display;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import com.getcapacitor.BridgeActivity;

import org.json.JSONObject;

public class MainActivity extends BridgeActivity {

    private static final String TAG = "WheelOfFortune";
    private static final String BRIDGE_NAME = "__ANDROID_PRESENTER_BRIDGE__";
    private static final String DEFAULT_SERVER_URL = "https://localhost";
    private static final String TV_VIEW_PATH = "/?view=tv";

    private DisplayManager displayManager;
    private DisplayManager.DisplayListener displayListener;
    private TvPresentation tvPresentation;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        displayManager = (DisplayManager) getSystemService(Context.DISPLAY_SERVICE);

        if (displayManager != null) {
            displayListener = new DisplayManager.DisplayListener() {
                @Override
                public void onDisplayAdded(int displayId) {
                    syncPresentationDisplay();
                }

                @Override
                public void onDisplayRemoved(int displayId) {
                    syncPresentationDisplay();
                }

                @Override
                public void onDisplayChanged(int displayId) {
                    syncPresentationDisplay();
                }
            };
            displayManager.registerDisplayListener(displayListener, new Handler(Looper.getMainLooper()));
        }

        WebView hostWebView = getHostWebView();
        if (hostWebView != null) {
            hostWebView.addJavascriptInterface(new HostBridgeInterface(), BRIDGE_NAME);
            hostWebView.post(this::syncPresentationDisplay);
        }
    }

    /** JavaScript bridge exposed to the host (teacher remote) web view. */
    public class HostBridgeInterface {

        @JavascriptInterface
        public void postMessage(final String jsonPayload) {
            runOnUiThread(() -> {
                if (tvPresentation != null) {
                    tvPresentation.deliverMessageFromHost(jsonPayload);
                }
            });
        }

        @JavascriptInterface
        public boolean isExternalDisplayConnected() {
            return tvPresentation != null && tvPresentation.isShowing();
        }
    }

    /** Mirrors the attached presentation display state onto the host web view. */
    private void syncPresentationDisplay() {
        if (displayManager == null || isFinishing() || isDestroyed()) {
            return;
        }

        Display[] presentationDisplays = displayManager.getDisplays(DisplayManager.DISPLAY_CATEGORY_PRESENTATION);

        if (presentationDisplays.length > 0) {
            if (tvPresentation == null) {
                showTvPresentation(presentationDisplays[0]);
            }
        } else if (tvPresentation != null) {
            dismissTvPresentation();
            notifyDisplayChanged(false);
        }
    }

    private void showTvPresentation(Display display) {
        if (getBridge() == null) {
            return;
        }

        String serverUrl = getBridge().getServerUrl();
        String baseUrl = (serverUrl == null || serverUrl.isEmpty()) ? DEFAULT_SERVER_URL : serverUrl;
        String tvUrl = baseUrl + TV_VIEW_PATH;

        TvPresentation presentation = new TvPresentation(
            this,
            display,
            tvUrl,
            getBridge().getLocalServer(),
            this::deliverMessageToHost
        );
        presentation.setOnDismissListener(dialog -> {
            if (tvPresentation == dialog) {
                tvPresentation = null;
            }
        });

        try {
            presentation.show();
            tvPresentation = presentation;
            notifyDisplayChanged(true);
        } catch (Exception e) {
            Log.w(TAG, "Unable to show the TV presentation on display " + display.getDisplayId(), e);
            tvPresentation = null;
        }
    }

    private void dismissTvPresentation() {
        TvPresentation presentation = tvPresentation;
        tvPresentation = null;
        if (presentation != null) {
            try {
                presentation.dismiss();
            } catch (Exception e) {
                Log.w(TAG, "Unable to dismiss the TV presentation", e);
            }
        }
    }

    /** Relays a TV envelope into the host web view. */
    private void deliverMessageToHost(String rawJson) {
        WebView hostWebView = getHostWebView();
        if (hostWebView == null) {
            return;
        }
        String script =
            "if (window.__onAndroidPresenterMessage) { window.__onAndroidPresenterMessage(" +
            JSONObject.quote(rawJson) +
            "); }";
        hostWebView.post(() -> hostWebView.evaluateJavascript(script, null));
    }

    /** Notifies the host web view that an external display was attached or detached. */
    private void notifyDisplayChanged(boolean connected) {
        WebView hostWebView = getHostWebView();
        if (hostWebView == null) {
            return;
        }
        String script =
            "if (window.__onAndroidDisplayChanged) { window.__onAndroidDisplayChanged(" +
            (connected ? "true" : "false") +
            "); }";
        hostWebView.post(() -> hostWebView.evaluateJavascript(script, null));
    }

    private WebView getHostWebView() {
        if (getBridge() == null) {
            return null;
        }
        return getBridge().getWebView();
    }

    @Override
    public void onDestroy() {
        if (displayManager != null && displayListener != null) {
            displayManager.unregisterDisplayListener(displayListener);
            displayListener = null;
        }
        dismissTvPresentation();
        super.onDestroy();
    }
}
