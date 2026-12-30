package app.bachatcopilot.mobile;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import androidx.core.view.WindowCompat;
import com.getcapacitor.BridgeActivity;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {
    private String initialHash = "";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(BachatNativePlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView())
            .setAppearanceLightStatusBars(false);
        handleIncomingIntent(getIntent(), false);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleIncomingIntent(intent, true);
    }

    @Override
    public void onStart() {
        super.onStart();
        if (getBridge() != null && getBridge().getWebView() != null) {
            String url = getBridge().getWebView().getUrl();
            if (url == null || url.equals("https://localhost/") || url.equals("https://localhost")) {
                String target = "https://localhost/app/?demo=1" + (initialHash == null ? "" : initialHash);
                getBridge().getWebView().loadUrl(target);
            }
        }
    }

    private void handleIncomingIntent(Intent intent, boolean dispatchNow) {
        if (intent == null) return;
        String action = intent.getAction();
        String hash = intent.getStringExtra("targetHash");
        if (hash != null && !hash.isEmpty()) {
            initialHash = hash;
            if (dispatchNow && getBridge() != null && getBridge().getWebView() != null) {
                getBridge().getWebView().loadUrl("https://localhost/app/?demo=1" + hash);
            }
        }
        if (Intent.ACTION_ASSIST.equals(action) || Intent.ACTION_VOICE_COMMAND.equals(action)) {
            initialHash = "#assistant";
            if (dispatchNow && getBridge() != null && getBridge().getWebView() != null) {
                getBridge().getWebView().loadUrl("https://localhost/app/?demo=1#assistant");
            }
        }
        if (Intent.ACTION_SEND.equals(action)) {
            String text = intent.getStringExtra(Intent.EXTRA_TEXT);
            Uri stream = intent.getParcelableExtra(Intent.EXTRA_STREAM);
            if (text != null) BachatNativePlugin.pendingSharedText = text;
            if (stream != null) BachatNativePlugin.pendingSharedUri = stream.toString();
            if (dispatchNow && getBridge() != null && getBridge().getWebView() != null && text != null) {
                String safe = JSONObject.quote(text);
                getBridge().getWebView().post(() ->
                    getBridge().getWebView().evaluateJavascript(
                        "window.dispatchEvent(new CustomEvent('bachat:shared',{detail:{text:" + safe + "}}));",
                        null
                    )
                );
            }
        }
    }
}
