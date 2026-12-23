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

import java.util.concurrent.atomic.AtomicBoolean;

public class MainActivity extends BridgeActivity {

    private static final String TAG = "WheelOfFortune";
    private static final String BRIDGE_NAME = "__ANDROID_PRESENTER_BRIDGE__";
    private static final String DEFAULT_SERVER_URL = "https://localhost";
    private static final String TV_VIEW_PATH = "/?view=tv";
    private static final long DISPLAY_DEBOUNCE_MS = 250L;

    private DisplayManager displayManager;
    private DisplayManager.DisplayListener displayListener;
    private TvPresentation tvPresentation;

    /**
     * Presentation state readable from any thread: the host WebView evaluates bridge
     * methods on its own JavaBridge thread, so a plain field would race.
     */
    private final AtomicBoolean externalDisplayConnected = new AtomicBoolean(false);
    private final Handler mainHandler = new Handler(Looper.getMainLooper());

    /** Debounced reconciliation so HDMI/Cast mode flapping cannot thrash the presentation. */
    private final Runnable syncPresentationRunnable = this::syncPresentationDisplay;

    private boolean lastNotifiedConnected = false;
    private int presentationDisplayId = Display.DEFAULT_DISPLAY;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        displayManager = (DisplayManager) getSystemService(Context.DISPLAY_SERVICE);

        if (displayManager != null) {
            displayListener = new DisplayManager.DisplayListener() {
                @Override
                public void onDisplayAdded(int displayId) {
                    // A TV appearing must be reconciled immediately.
                    mainHandler.removeCallbacks(syncPresentationRunnable);
                    syncPresentationDisplay();
                }

                @Override
                public void onDisplayRemoved(int displayId) {
                    mainHandler.removeCallbacks(syncPresentationRunnable);
                    syncPresentationDisplay();
                }

                @Override
                public void onDisplayChanged(int displayId) {
                    // Mode/state churn on unrelated displays must not touch the presentation.
                    if (displayId != presentationDisplayId) {
                        return;
                    }
                    mainHandler.removeCallbacks(syncPresentationRunnable);
                    mainHandler.postDelayed(syncPresentationRunnable, DISPLAY_DEBOUNCE_MS);
                }
            };
            displayManager.registerDisplayListener(displayListener, mainHandler);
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
                TvPresentation presentation = tvPresentation;
                if (presentation != null) {
                    presentation.deliverMessageFromHost(jsonPayload);
                }
            });
        }

        @JavascriptInterface
        public boolean isExternalDisplayConnected() {
            // Called off the UI thread: the AtomicBoolean read is race free.
            return externalDisplayConnected.get();
        }
    }

    /** Mirrors the attached presentation display state onto the host web view. */
    private void syncPresentationDisplay() {
        if (displayManager == null || isFinishing() || isDestroyed()) {
            return;
        }

        Display[] presentationDisplays = displayManager.getDisplays(DisplayManager.DISPLAY_CATEGORY_PRESENTATION);

        if (presentationDisplays.length > 0) {
            Display target = presentationDisplays[0];
            if (tvPresentation == null) {
                showTvPresentation(target);
            } else if (presentationDisplayId != target.getDisplayId()) {
                // The HDMI/Cast target changed: move the TV screen across.
                dismissTvPresentation();
                showTvPresentation(target);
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
            // B5: a TV pulled off the HDMI port (or a cast session ending) must reach the
            // teacher's phone, otherwise the remote keeps talking to a dead screen.
            if (tvPresentation == dialog) {
                tvPresentation = null;
            }
            externalDisplayConnected.set(false);
            notifyDisplayChanged(false);
            mainHandler.removeCallbacks(syncPresentationRunnable);
            mainHandler.post(syncPresentationRunnable);
        });

        // Assign before showing so bridge calls and lifecycle callbacks always see
        // the live dialog instead of a half-created presentation.
        tvPresentation = presentation;
        presentationDisplayId = display.getDisplayId();

        try {
            presentation.show();
            externalDisplayConnected.set(true);
            notifyDisplayChanged(true);
        } catch (Exception e) {
            Log.w(TAG, "Unable to show the TV presentation on display " + display.getDisplayId(), e);
            tvPresentation = null;
            externalDisplayConnected.set(false);
            notifyDisplayChanged(false);
            try {
                // A failed show can still own a window: release it so no WebView leaks.
                presentation.dismiss();
            } catch (Exception dismissError) {
                Log.w(TAG, "Unable to dismiss the failed TV presentation", dismissError);
            }
        }
    }

    private void dismissTvPresentation() {
        if (Looper.myLooper() != Looper.getMainLooper()) {
            mainHandler.post(this::dismissTvPresentation);
            return;
        }

        TvPresentation presentation = tvPresentation;
        tvPresentation = null;
        externalDisplayConnected.set(false);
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
        // Display callbacks fire in bursts; the teacher's phone only needs transitions.
        if (connected == lastNotifiedConnected) {
            return;
        }
        lastNotifiedConnected = connected;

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
    public void onPause() {
        // Physical TVs keep the secondary WebView running unless it is paused with its host.
        if (tvPresentation != null) {
            tvPresentation.pauseWebView();
        }
        super.onPause();
    }

    @Override
    public void onResume() {
        super.onResume();
        if (tvPresentation != null) {
            tvPresentation.resumeWebView();
        }
        syncPresentationDisplay();
    }

    @Override
    public void onDestroy() {
        mainHandler.removeCallbacks(syncPresentationRunnable);

        if (displayManager != null && displayListener != null) {
            displayManager.unregisterDisplayListener(displayListener);
            displayListener = null;
        }

        dismissTvPresentation();
        super.onDestroy();
    }
}
