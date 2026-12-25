package com.spotless.mobile;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

public class MainActivity extends Activity {

    private static final int FILE_CHOOSER_REQUEST = 1001;
    private static final int SAVE_FILE_REQUEST = 1002;
    private static final int COLOR_DARK_BG = Color.parseColor("#0F172A");
    private static final int COLOR_LIGHT_BG = Color.parseColor("#F8FAFC");

    private FrameLayout rootLayout;
    private WebView webView;
    private ValueCallback<Uri[]> filePathCallback;
    private String pendingSaveContent;

    @SuppressLint({"SetJavaScriptEnabled", "JavascriptInterface"})
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        rootLayout = new FrameLayout(this);
        rootLayout.setBackgroundColor(COLOR_DARK_BG);
        setContentView(rootLayout);

        applyWindowInsets(rootLayout);
        applySystemBars(true);

        try {
            initWebView();
        } catch (Throwable t) {
            showFallbackError("Failed to initialize WebView", t);
        }
    }

    @SuppressLint({"SetJavaScriptEnabled", "JavascriptInterface"})
    private void initWebView() {
        webView = new WebView(this);
        webView.setBackgroundColor(COLOR_DARK_BG);
        webView.setLayoutParams(new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
        ));

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);

        webView.addJavascriptInterface(new AndroidBridge(this), "AndroidBridge");

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request != null && request.isForMainFrame()) {
                    String desc = (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && error != null)
                            ? String.valueOf(error.getDescription())
                            : "Unable to load app assets.";
                    showFallbackError("Page load error", new RuntimeException(desc));
                }
            }

            @Override
            public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                try {
                    rootLayout.removeView(view);
                    view.destroy();
                    webView = null;
                    initWebView();
                } catch (Throwable t) {
                    showFallbackError("WebView renderer stopped", t);
                }
                return true;
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(
                    WebView view,
                    ValueCallback<Uri[]> callback,
                    FileChooserParams params
            ) {
                if (filePathCallback != null) {
                    filePathCallback.onReceiveValue(null);
                }
                filePathCallback = callback;

                Intent intent = new Intent(Intent.ACTION_GET_CONTENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("*/*");
                try {
                    startActivityForResult(Intent.createChooser(intent, "Open code file"), FILE_CHOOSER_REQUEST);
                } catch (Exception e) {
                    filePathCallback = null;
                    safeToast("No file picker available");
                    return false;
                }
                return true;
            }
        });

        rootLayout.removeAllViews();
        rootLayout.addView(webView);
        webView.loadUrl("file:///android_asset/www/index.html");
    }

    private void applyWindowInsets(final View target) {
        try {
            target.setOnApplyWindowInsetsListener((v, insets) -> {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    int typeMask = WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime();
                    android.graphics.Insets bars = insets.getInsets(typeMask);
                    v.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                } else {
                    v.setPadding(
                            insets.getSystemWindowInsetLeft(),
                            insets.getSystemWindowInsetTop(),
                            insets.getSystemWindowInsetRight(),
                            insets.getSystemWindowInsetBottom()
                    );
                }
                return insets;
            });
            if (target.isAttachedToWindow()) {
                target.requestApplyInsets();
            }
        } catch (Throwable ignored) {
        }
    }

    private void applySystemBars(final boolean dark) {
        try {
            int bg = dark ? COLOR_DARK_BG : COLOR_LIGHT_BG;
            rootLayout.setBackgroundColor(bg);
            Window window = getWindow();
            if (window == null) return;
            if (Build.VERSION.SDK_INT < 35) {
                window.setStatusBarColor(bg);
                window.setNavigationBarColor(bg);
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                WindowInsetsController controller = window.getInsetsController();
                if (controller != null) {
                    int mask = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                            | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                    controller.setSystemBarsAppearance(dark ? 0 : mask, mask);
                }
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                View decor = window.getDecorView();
                int flags = decor.getSystemUiVisibility();
                if (dark) {
                    flags &= ~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
                } else {
                    flags |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
                }
                decor.setSystemUiVisibility(flags);
            }
        } catch (Throwable ignored) {
        }
    }

    private void showFallbackError(String title, Throwable error) {
        runOnUiThread(() -> {
            final String details = title + "\n\n"
                    + (error != null ? error.getClass().getSimpleName() + ": " + error.getMessage() : "Unknown error")
                    + "\n\nAndroid " + Build.VERSION.RELEASE + " (API " + Build.VERSION.SDK_INT + ")";

            ScrollView scroll = new ScrollView(this);
            scroll.setBackgroundColor(COLOR_DARK_BG);

            LinearLayout box = new LinearLayout(this);
            box.setOrientation(LinearLayout.VERTICAL);
            box.setGravity(Gravity.CENTER_HORIZONTAL);
            box.setPadding(48, 96, 48, 48);

            TextView tv = new TextView(this);
            tv.setText(details);
            tv.setTextColor(Color.parseColor("#F1F5F9"));
            tv.setTextSize(14f);
            tv.setTextIsSelectable(true);
            box.addView(tv);

            Button copyBtn = new Button(this);
            copyBtn.setText("Copy Error Details");
            copyBtn.setOnClickListener(v -> {
                ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                if (cm != null) {
                    cm.setPrimaryClip(ClipData.newPlainText("Spotless Error", details));
                    Toast.makeText(this, "Error copied", Toast.LENGTH_SHORT).show();
                }
            });
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.WRAP_CONTENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
            );
            lp.topMargin = 36;
            box.addView(copyBtn, lp);

            scroll.addView(box);
            rootLayout.removeAllViews();
            rootLayout.addView(scroll);
        });
    }

    private void safeToast(final String message) {
        runOnUiThread(() -> {
            try {
                Toast.makeText(getApplicationContext(), message, Toast.LENGTH_SHORT).show();
            } catch (Throwable ignored) {
            }
        });
    }

    private void startSaveFile(final String filename, final String content) {
        runOnUiThread(() -> {
            pendingSaveContent = content != null ? content : "";
            Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
            intent.addCategory(Intent.CATEGORY_OPENABLE);
            intent.setType("text/plain");
            intent.putExtra(Intent.EXTRA_TITLE, (filename != null && !filename.isEmpty()) ? filename : "formatted.txt");
            try {
                startActivityForResult(intent, SAVE_FILE_REQUEST);
            } catch (Throwable t) {
                pendingSaveContent = null;
                safeToast("Unable to open save dialog");
            }
        });
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == FILE_CHOOSER_REQUEST && filePathCallback != null) {
            Uri[] results = null;
            if (resultCode == Activity.RESULT_OK && data != null && data.getData() != null) {
                results = new Uri[]{data.getData()};
            }
            filePathCallback.onReceiveValue(results);
            filePathCallback = null;
            return;
        }
        if (requestCode == SAVE_FILE_REQUEST) {
            if (resultCode == Activity.RESULT_OK && data != null && data.getData() != null && pendingSaveContent != null) {
                Uri uri = data.getData();
                try (OutputStream out = getContentResolver().openOutputStream(uri)) {
                    if (out != null) {
                        out.write(pendingSaveContent.getBytes(StandardCharsets.UTF_8));
                        out.flush();
                        safeToast("File saved");
                    }
                } catch (Throwable t) {
                    safeToast("Save failed: " + t.getMessage());
                }
            }
            pendingSaveContent = null;
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            try {
                webView.destroy();
            } catch (Throwable ignored) {
            }
            webView = null;
        }
        super.onDestroy();
    }

    public static class AndroidBridge {
        private final MainActivity activity;

        AndroidBridge(MainActivity activity) {
            this.activity = activity;
        }

        @JavascriptInterface
        public void shareText(final String title, final String text) {
            activity.runOnUiThread(() -> {
                try {
                    Intent intent = new Intent(Intent.ACTION_SEND);
                    intent.setType("text/plain");
                    intent.putExtra(Intent.EXTRA_SUBJECT, title != null ? title : "Spotless Code");
                    intent.putExtra(Intent.EXTRA_TEXT, text != null ? text : "");
                    Intent chooser = Intent.createChooser(intent, "Share formatted code");
                    activity.startActivity(chooser);
                } catch (Throwable t) {
                    activity.safeToast("Unable to share");
                }
            });
        }

        @JavascriptInterface
        public void copyText(final String text) {
            activity.runOnUiThread(() -> {
                try {
                    ClipboardManager cm = (ClipboardManager) activity.getSystemService(Context.CLIPBOARD_SERVICE);
                    if (cm != null) {
                        cm.setPrimaryClip(ClipData.newPlainText("Spotless Code", text != null ? text : ""));
                    }
                } catch (Throwable ignored) {
                }
            });
        }

        @JavascriptInterface
        public void saveFile(final String filename, final String content) {
            activity.startSaveFile(filename, content);
        }

        @JavascriptInterface
        public void toast(final String message) {
            activity.safeToast(message != null ? message : "");
        }

        @JavascriptInterface
        public void setSystemBarTheme(final boolean dark) {
            activity.runOnUiThread(() -> activity.applySystemBars(dark));
        }
    }
}
