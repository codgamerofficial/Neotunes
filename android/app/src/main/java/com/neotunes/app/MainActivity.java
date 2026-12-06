package com.neotunes.app;

import android.os.Bundle;
import android.webkit.WebSettings;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(AudioDevicePlugin.class);
        super.onCreate(savedInstanceState);
        try {
            if (this.bridge != null && this.bridge.getWebView() != null) {
                WebSettings settings = this.bridge.getWebView().getSettings();
                settings.setMediaPlaybackRequiresUserGesture(false);
                settings.setJavaScriptEnabled(true);
                settings.setDomStorageEnabled(true);
            }
        } catch (Exception e) {
            e.printStackTrace();
        }
    }

    @Override
    public void onPause() {
        super.onPause();
        // Keep WebView media & JS timers running across screen lock while foreground audio service is active
        try {
            if (MediaPlaybackService.isActive() && this.bridge != null && this.bridge.getWebView() != null) {
                this.bridge.getWebView().onResume();
                this.bridge.getWebView().resumeTimers();
            }
        } catch (Exception ignored) {}
    }
}
