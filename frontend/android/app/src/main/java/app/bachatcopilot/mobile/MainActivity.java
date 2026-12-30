package app.bachatcopilot.mobile;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import androidx.core.view.WindowCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView())
            .setAppearanceLightStatusBars(true);
    }

    @Override
    public void onStart() {
        super.onStart();
        if (getBridge() != null && getBridge().getWebView() != null) {
            String url = getBridge().getWebView().getUrl();
            if (url == null || url.equals("https://localhost/") || url.equals("https://localhost")) {
                getBridge().getWebView().loadUrl("https://localhost/app/?demo=1");
            }
        }
    }
}
