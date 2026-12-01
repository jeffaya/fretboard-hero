package com.guitar.fretboardhero;

import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertTrue;

import android.app.Activity;
import android.app.Instrumentation;
import android.content.Context;
import android.content.Intent;
import android.media.AudioManager;
import android.os.SystemClock;
import android.view.InputDevice;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebView;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import java.util.function.BooleanSupplier;
import org.json.JSONArray;
import org.junit.Test;
import org.junit.runner.RunWith;

@RunWith(AndroidJUnit4.class)
public class MicrophoneTest {
    private final Instrumentation instrumentation = InstrumentationRegistry.getInstrumentation();

    private WebView findWebView(View root) {
        if (root instanceof WebView) return (WebView) root;
        if (root instanceof ViewGroup) {
            ViewGroup group = (ViewGroup) root;
            for (int i = 0; i < group.getChildCount(); i++) {
                WebView child = findWebView(group.getChildAt(i));
                if (child != null) return child;
            }
        }
        return null;
    }

    private String evaluate(WebView web, String script) {
        CompletableFuture<String> result = new CompletableFuture<>();
        instrumentation.runOnMainSync(() -> web.evaluateJavascript(script, result::complete));
        try {
            return result.get(10, TimeUnit.SECONDS);
        } catch (Exception e) {
            throw new AssertionError("WebView did not answer: " + script, e);
        }
    }

    private void await(String message, BooleanSupplier condition) {
        long deadline = SystemClock.elapsedRealtime() + 45000;
        while (SystemClock.elapsedRealtime() < deadline) {
            if (condition.getAsBoolean()) return;
            SystemClock.sleep(200);
        }
        assertTrue(message, condition.getAsBoolean());
    }

    private void tap(WebView web, String selector) throws Exception {
        JSONArray fraction = new JSONArray(evaluate(web, "(() => {const e=document.querySelector('" + selector +
            "'); e.scrollIntoView({block:'center',behavior:'instant'}); const r=e.getBoundingClientRect();" +
            "return [(r.x+r.width/2)/innerWidth,(r.y+r.height/2)/innerHeight]})()"));
        float x = (float) fraction.getDouble(0) * web.getWidth();
        float y = (float) fraction.getDouble(1) * web.getHeight();
        instrumentation.runOnMainSync(() -> {
            long down = SystemClock.uptimeMillis();
            for (int action : new int[]{MotionEvent.ACTION_DOWN, MotionEvent.ACTION_UP}) {
                MotionEvent event = MotionEvent.obtain(down, SystemClock.uptimeMillis(), action, x, y, 0);
                event.setSource(InputDevice.SOURCE_TOUCHSCREEN);
                web.dispatchTouchEvent(event);
                event.recycle();
            }
        });
    }

    @Test
    public void releaseWebViewCapturesAfterPermissionAndStopsOnToggle() throws Exception {
        Context target = instrumentation.getTargetContext();
        Intent launch = target.getPackageManager().getLaunchIntentForPackage(target.getPackageName());
        assertNotNull(launch);
        Activity activity = instrumentation.startActivitySync(launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        try {
            CompletableFuture<WebView> found = new CompletableFuture<>();
            instrumentation.runOnMainSync(() -> found.complete(findWebView(activity.getWindow().getDecorView())));
            WebView web = found.get(10, TimeUnit.SECONDS);
            assertNotNull(web);
            AudioManager audio = target.getSystemService(AudioManager.class);
            await("Fretboard Hero did not open", () -> "true".equals(evaluate(web,
                    "document.body?.getAttribute('aria-busy')==='false' && !!document.querySelector('.tuner-dialog')")));
            tap(web, "#homeTuner");
            await("The tuner did not open after tapping its home button", () -> "true".equals(evaluate(web,
                    "document.querySelector('.tuner-dialog').open")));
            try {
                await("No audio capture in the release WebView", () -> !audio.getActiveRecordingConfigurations().isEmpty());
            } catch (AssertionError e) {
                throw new AssertionError("Android has no active recording. Tuner status: " +
                        evaluate(web, "document.querySelector('.tuner-status').textContent"), e);
            }
            await("Tuner could not start audio analysis", () -> "true".equals(evaluate(web,
                    "!!document.querySelector('.tuner-mic[aria-checked=true][aria-busy=false]')")));
            tap(web, ".tuner-mic");
            await("Android kept recording after the switch was turned off", () -> audio.getActiveRecordingConfigurations().isEmpty());
        } finally {
            instrumentation.runOnMainSync(activity::finish);
        }
    }
}
