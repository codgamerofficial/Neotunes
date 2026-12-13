package com.neotunes.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.media.AudioAttributes;
import android.media.AudioDeviceCallback;
import android.media.AudioDeviceInfo;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import androidx.core.content.ContextCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.BufferedReader;
import java.io.ByteArrayInputStream;
import java.io.FilterInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URI;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;
import org.json.JSONObject;

@CapacitorPlugin(name = "AudioDevice")
public class AudioDevicePlugin extends Plugin {

    private static final String INNERTUBE_KEY = "AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8";
    private static final String IOS_UA = "com.google.ios.youtube/20.11.6 (iPhone10,4; U; CPU iOS 16_7_7 like Mac OS X)";
    private static final String ANDROID_VR_UA = "com.google.android.apps.youtube.vr.oculus/1.65.10 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip";
    private static final ExecutorService STREAM_EXECUTOR = Executors.newCachedThreadPool();
    private static final ConcurrentHashMap<String, CachedStream> STREAM_CACHE = new ConcurrentHashMap<>();
    private static volatile String cachedVisitorData = null;

    private static class CachedStream {
        final String url;
        final String mimeType;
        final int bitrate;
        final long contentLength;
        final String client;
        final String userAgent;
        final long expiresAt;

        CachedStream(
                String url,
                String mimeType,
                int bitrate,
                long contentLength,
                String client,
                String userAgent,
                long expiresAt) {
            this.url = url;
            this.mimeType = mimeType;
            this.bitrate = bitrate;
            this.contentLength = contentLength;
            this.client = client;
            this.userAgent = userAgent;
            this.expiresAt = expiresAt;
        }
    }

    private AudioManager audioManager;
    private AudioDeviceCallback audioDeviceCallback;
    private BroadcastReceiver noisyReceiver;
    private AudioManager.OnAudioFocusChangeListener audioFocusChangeListener;
    private AudioFocusRequest audioFocusRequest;

    @Override
    public void load() {
        super.load();
        Context context = getContext();
        audioManager = (AudioManager) context.getSystemService(Context.AUDIO_SERVICE);

        if (audioManager != null) {
            audioDeviceCallback = new AudioDeviceCallback() {
                @Override
                public void onAudioDevicesAdded(AudioDeviceInfo[] addedDevices) {
                    notifyAudioOutputChanged();
                }

                @Override
                public void onAudioDevicesRemoved(AudioDeviceInfo[] removedDevices) {
                    notifyAudioOutputChanged();
                }
            };
            audioManager.registerAudioDeviceCallback(audioDeviceCallback, new Handler(Looper.getMainLooper()));
        }

        // 2. Audio Focus Change Listener
        audioFocusChangeListener = new AudioManager.OnAudioFocusChangeListener() {
            @Override
            public void onAudioFocusChange(int focusChange) {
                JSObject ret = new JSObject();
                switch (focusChange) {
                    case AudioManager.AUDIOFOCUS_GAIN:
                        ret.put("focus", "GAIN");
                        break;
                    case AudioManager.AUDIOFOCUS_LOSS:
                        ret.put("focus", "LOSS");
                        break;
                    case AudioManager.AUDIOFOCUS_LOSS_TRANSIENT:
                        ret.put("focus", "LOSS_TRANSIENT");
                        break;
                    case AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK:
                        ret.put("focus", "LOSS_TRANSIENT_CAN_DUCK");
                        break;
                    default:
                        ret.put("focus", "UNKNOWN");
                        break;
                }
                notifyListeners("audioFocusChange", ret);
            }
        };

        // Listen for headphone unplug / noisy audio events
        noisyReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                if (AudioManager.ACTION_AUDIO_BECOMING_NOISY.equals(intent.getAction())) {
                    JSObject ret = new JSObject();
                    ret.put("event", "becomingNoisy");
                    notifyListeners("audioBecomingNoisy", ret);
                }
                notifyAudioOutputChanged();
            }
        };

        IntentFilter filter = new IntentFilter();
        filter.addAction(AudioManager.ACTION_AUDIO_BECOMING_NOISY);
        filter.addAction(Intent.ACTION_HEADSET_PLUG);
        ContextCompat.registerReceiver(context, noisyReceiver, filter, ContextCompat.RECEIVER_EXPORTED);
    }

    @PluginMethod
    public void requestAudioFocus(PluginCall call) {
        if (audioManager == null) {
            call.resolve();
            return;
        }
        int res;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            AudioAttributes attrs = new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                    .build();
            audioFocusRequest = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                    .setAudioAttributes(attrs)
                    .setAcceptsDelayedFocusGain(true)
                    .setOnAudioFocusChangeListener(audioFocusChangeListener)
                    .build();
            res = audioManager.requestAudioFocus(audioFocusRequest);
        } else {
            res = requestAudioFocusLegacy();
        }
        JSObject ret = new JSObject();
        ret.put("granted", res == AudioManager.AUDIOFOCUS_REQUEST_GRANTED);
        call.resolve(ret);
    }

    @SuppressWarnings("deprecation")
    private int requestAudioFocusLegacy() {
        return audioManager.requestAudioFocus(
                audioFocusChangeListener,
                AudioManager.STREAM_MUSIC,
                AudioManager.AUDIOFOCUS_GAIN);
    }

    @PluginMethod
    public void abandonAudioFocus(PluginCall call) {
        if (audioManager != null) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                if (audioFocusRequest != null) {
                    audioManager.abandonAudioFocusRequest(audioFocusRequest);
                    audioFocusRequest = null;
                }
            } else if (audioFocusChangeListener != null) {
                abandonAudioFocusLegacy();
            }
        }
        call.resolve();
    }

    @SuppressWarnings("deprecation")
    private void abandonAudioFocusLegacy() {
        audioManager.abandonAudioFocus(audioFocusChangeListener);
    }

    @PluginMethod
    public void startBackgroundService(PluginCall call) {
        Context context = getContext();
        if (context == null) {
            call.resolve();
            return;
        }
        Intent svc = new Intent(context, MediaPlaybackService.class);
        svc.setAction(MediaPlaybackService.ACTION_START);
        svc.putExtra("title", call.getString("title", "NeoTunes"));
        svc.putExtra("artist", call.getString("artist", "Playing Audio"));
        svc.putExtra("isPlaying", call.getBoolean("isPlaying", true));
        try {
            ContextCompat.startForegroundService(context, svc);
        } catch (Exception ignored) {
        }
        call.resolve();
    }

    @PluginMethod
    public void updateMediaMetadata(PluginCall call) {
        Context context = getContext();
        if (context == null || !MediaPlaybackService.isActive()) {
            call.resolve();
            return;
        }
        Intent svc = new Intent(context, MediaPlaybackService.class);
        svc.setAction(MediaPlaybackService.ACTION_UPDATE);
        svc.putExtra("title", call.getString("title", ""));
        svc.putExtra("artist", call.getString("artist", ""));
        svc.putExtra("isPlaying", call.getBoolean("isPlaying", true));
        try {
            ContextCompat.startForegroundService(context, svc);
        } catch (Exception ignored) {
        }
        call.resolve();
    }

    @PluginMethod
    public void stopBackgroundService(PluginCall call) {
        Context context = getContext();
        if (context != null) {
            try {
                Intent svc = new Intent(context, MediaPlaybackService.class);
                svc.setAction(MediaPlaybackService.ACTION_STOP);
                context.startService(svc);
            } catch (Exception ignored) {
            }
        }
        call.resolve();
    }

    @PluginMethod
    public void resolveAudioStream(PluginCall call) {
        String videoId = call.getString("videoId", "");
        if (videoId == null || !videoId.matches("^[a-zA-Z0-9_-]{11}$")) {
            JSObject empty = new JSObject();
            empty.put("url", "");
            call.resolve(empty);
            return;
        }

        long now = System.currentTimeMillis();
        CachedStream cached = STREAM_CACHE.get(videoId);
        if (cached != null && cached.expiresAt > now) {
            call.resolve(toStreamResult(cached));
            return;
        }

        STREAM_EXECUTOR.execute(() -> {
            CachedStream resolved = resolveCachedNativeStream(videoId, false);
            if (resolved != null && !resolved.url.isEmpty()) {
                call.resolve(toStreamResult(resolved));
            } else {
                JSObject empty = new JSObject();
                empty.put("url", "");
                call.resolve(empty);
            }
        });
    }

    private JSObject toStreamResult(CachedStream s) {
        JSObject obj = new JSObject();
        obj.put("url", s.url);
        obj.put("mimeType", s.mimeType);
        obj.put("bitrate", s.bitrate);
        obj.put("contentLength", s.contentLength);
        obj.put("client", s.client);
        return obj;
    }

    public static WebResourceResponse interceptNativeAudio(WebResourceRequest request) {
        Uri uri = request.getUrl();
        String method = request.getMethod() != null ? request.getMethod().toUpperCase(Locale.ROOT) : "GET";

        Map<String, String> cors = new HashMap<>();
        cors.put("Access-Control-Allow-Origin", "*");
        cors.put("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS");
        cors.put("Access-Control-Allow-Headers", "Range, Content-Type");
        cors.put("Access-Control-Expose-Headers", "Content-Range, Content-Length, Accept-Ranges, Content-Type");

        if ("OPTIONS".equals(method)) {
            return new WebResourceResponse("text/plain", "UTF-8", 204, "No Content", cors,
                    new ByteArrayInputStream(new byte[0]));
        }

        String videoId = uri != null ? uri.getQueryParameter("videoId") : null;
        if (videoId == null || !videoId.matches("^[a-zA-Z0-9_-]{11}$")) {
            return new WebResourceResponse("application/json", "UTF-8", 400, "Bad Request", cors,
                    new ByteArrayInputStream(new byte[0]));
        }

        CachedStream resolved = resolveCachedNativeStream(videoId, false);
        if (resolved == null || resolved.url.isEmpty()) {
            return new WebResourceResponse("application/json", "UTF-8", 404, "Not Found", cors,
                    new ByteArrayInputStream(new byte[0]));
        }

        String incomingRange = null;
        if (request.getRequestHeaders() != null) {
            incomingRange = request.getRequestHeaders().get("Range");
            if (incomingRange == null) {
                incomingRange = request.getRequestHeaders().get("range");
            }
        }

        HttpURLConnection conn = openUpstreamStream(resolved, method, incomingRange);
        try {
            if (conn != null) {
                int code = conn.getResponseCode();
                if (code == 403 || code == 410) {
                    conn.disconnect();
                    resolved = resolveCachedNativeStream(videoId, true);
                    if (resolved == null || resolved.url.isEmpty()) {
                        return new WebResourceResponse("application/json", "UTF-8", 404, "Not Found", cors,
                                new ByteArrayInputStream(new byte[0]));
                    }
                    conn = openUpstreamStream(resolved, method, incomingRange);
                    code = conn != null ? conn.getResponseCode() : 502;
                }

                if (conn != null && (code == 200 || code == 206)) {
                    Map<String, String> headers = new HashMap<>(cors);
                    String cType = conn.getContentType();
                    String mime = (cType != null && !cType.isEmpty()) ? cType.split(";")[0].trim() : resolved.mimeType;
                    headers.put("Content-Type", mime);
                    headers.put("Accept-Ranges", "bytes");

                    String cRange = conn.getHeaderField("Content-Range");
                    if (cRange != null && !cRange.isEmpty()) {
                        headers.put("Content-Range", cRange);
                    }
                    String cLen = conn.getHeaderField("Content-Length");
                    if (cLen != null && !cLen.isEmpty()) {
                        headers.put("Content-Length", cLen);
                    } else if (resolved.contentLength > 0 && code == 200) {
                        headers.put("Content-Length", String.valueOf(resolved.contentLength));
                    }

                    final HttpURLConnection activeConn = conn;
                    InputStream stream = "HEAD".equals(method)
                            ? new ByteArrayInputStream(new byte[0])
                            : new FilterInputStream(conn.getInputStream()) {
                                @Override
                                public void close() throws IOException {
                                    try {
                                        super.close();
                                    } finally {
                                        activeConn.disconnect();
                                    }
                                }
                            };
                    if ("HEAD".equals(method)) {
                        conn.disconnect();
                    }
                    String reason = code == 206 ? "Partial Content" : "OK";
                    return new WebResourceResponse(mime, null, code, reason, headers, stream);
                }
            }
        } catch (Exception ignored) {
            if (conn != null) {
                conn.disconnect();
            }
        }

        return new WebResourceResponse("application/json", "UTF-8", 502, "Bad Gateway", cors,
                new ByteArrayInputStream(new byte[0]));
    }

    private static HttpURLConnection openUpstreamStream(CachedStream resolved, String method, String rangeHeader) {
        try {
            URL url = URI.create(resolved.url).toURL();
            HttpURLConnection conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("HEAD".equals(method) ? "HEAD" : "GET");
            conn.setConnectTimeout(8000);
            conn.setReadTimeout(15000);
            conn.setInstanceFollowRedirects(true);
            conn.setRequestProperty("User-Agent", resolved.userAgent);
            conn.setRequestProperty("Accept", "*/*");
            if (rangeHeader != null && !rangeHeader.isEmpty()) {
                conn.setRequestProperty("Range", rangeHeader);
            }
            return conn;
        } catch (Exception ignored) {
            return null;
        }
    }

    private static CachedStream resolveCachedNativeStream(String videoId, boolean forceRefresh) {
        long now = System.currentTimeMillis();
        CachedStream cached = !forceRefresh ? STREAM_CACHE.get(videoId) : null;
        if (cached != null && cached.expiresAt > now) {
            return cached;
        }
        CachedStream resolved = fetchBestAudioStreamNative(videoId);
        if (resolved != null && !resolved.url.isEmpty()) {
            if (STREAM_CACHE.size() > 150) {
                STREAM_CACHE.clear();
            }
            STREAM_CACHE.put(videoId, resolved);
            return resolved;
        }
        return null;
    }

    private static CachedStream fetchBestAudioStreamNative(String videoId) {
        // Attempt 1: YouTube iOS client (direct audio/mp4 AAC on phone residential IP)
        CachedStream hit = queryInnertubeClient(videoId, "IOS", "20.11.6", "5", IOS_UA, null);
        if (hit != null)
            return hit;

        // Attempt 2: Fetch visitorData and retry ANDROID_VR client
        String visitor = getOrFetchVisitorData();
        return queryInnertubeClient(videoId, "ANDROID_VR", "1.65.10", "28", ANDROID_VR_UA, visitor);
    }

    private static String getOrFetchVisitorData() {
        if (cachedVisitorData != null && !cachedVisitorData.isEmpty()) {
            return cachedVisitorData;
        }
        try {
            JSONObject client = new JSONObject();
            client.put("clientName", "WEB");
            client.put("clientVersion", "2.20260623.01.00");
            JSONObject context = new JSONObject();
            context.put("client", client);
            JSONObject body = new JSONObject();
            body.put("context", context);

            String resp = postJson(
                    "https://www.youtube.com/youtubei/v1/visitor_id?key=" + INNERTUBE_KEY + "&prettyPrint=false",
                    body.toString(),
                    "Mozilla/5.0",
                    "1",
                    "2.20260623.01.00",
                    null);
            if (resp != null) {
                JSONObject json = new JSONObject(resp);
                JSONObject rc = json.optJSONObject("responseContext");
                if (rc != null) {
                    String vd = rc.optString("visitorData", "");
                    if (!vd.isEmpty()) {
                        cachedVisitorData = vd;
                        return vd;
                    }
                }
            }
        } catch (Exception ignored) {
        }
        return null;
    }

    private static CachedStream queryInnertubeClient(
            String videoId,
            String clientName,
            String clientVersion,
            String clientId,
            String userAgent,
            String visitorData) {
        try {
            JSONObject client = new JSONObject();
            client.put("clientName", clientName);
            client.put("clientVersion", clientVersion);
            client.put("hl", "en");
            client.put("gl", "IN");
            if ("IOS".equals(clientName)) {
                client.put("deviceMake", "Apple");
                client.put("deviceModel", "iPhone10,4");
                client.put("osName", "iOS");
                client.put("osVersion", "16.7.7.20H330");
            } else {
                client.put("deviceMake", "Oculus");
                client.put("deviceModel", "Quest 3");
                client.put("osName", "Android");
                client.put("osVersion", "12L");
                client.put("androidSdkVersion", 32);
            }
            if (visitorData != null && !visitorData.isEmpty()) {
                client.put("visitorData", visitorData);
            }

            JSONObject ctxObj = new JSONObject();
            ctxObj.put("client", client);
            JSONObject payload = new JSONObject();
            payload.put("videoId", videoId);
            payload.put("context", ctxObj);
            payload.put("contentCheckOk", true);
            payload.put("racyCheckOk", true);

            String raw = postJson(
                    "https://www.youtube.com/youtubei/v1/player?key=" + INNERTUBE_KEY + "&prettyPrint=false",
                    payload.toString(),
                    userAgent,
                    clientId,
                    clientVersion,
                    visitorData);
            if (raw == null || raw.isEmpty())
                return null;

            JSONObject json = new JSONObject(raw);
            JSONObject streaming = json.optJSONObject("streamingData");
            if (streaming == null)
                return null;

            JSONArray adaptive = streaming.optJSONArray("adaptiveFormats");
            JSONArray combined = streaming.optJSONArray("formats");

            String bestUrl = null;
            String bestMime = "audio/mp4";
            int bestBitrate = -1;
            long bestLength = 0;
            boolean bestIsMp4 = false;

            JSONArray[] pools = new JSONArray[] { adaptive, combined };
            for (JSONArray pool : pools) {
                if (pool == null)
                    continue;
                for (int i = 0; i < pool.length(); i++) {
                    JSONObject f = pool.optJSONObject(i);
                    if (f == null)
                        continue;
                    String url = f.optString("url", "");
                    String mime = f.optString("mimeType", "");
                    if (url.isEmpty() || !mime.startsWith("audio/"))
                        continue;

                    boolean isMp4 = mime.contains("audio/mp4");
                    int bitrate = f.optInt("bitrate", 0);
                    long len = f.optLong("contentLength", 0L);

                    boolean better = bestUrl == null
                            || (isMp4 && !bestIsMp4)
                            || (isMp4 == bestIsMp4 && bitrate > bestBitrate);
                    if (better) {
                        bestUrl = url;
                        bestMime = mime.split(";")[0];
                        bestBitrate = bitrate;
                        bestLength = len;
                        bestIsMp4 = isMp4;
                    }
                }
            }

            if (bestUrl == null || bestUrl.isEmpty())
                return null;
            return new CachedStream(
                    bestUrl,
                    bestMime,
                    bestBitrate,
                    bestLength,
                    clientName,
                    userAgent,
                    System.currentTimeMillis() + 20 * 60_000L);
        } catch (Exception ignored) {
            return null;
        }
    }

    private static String postJson(
            String endpoint,
            String bodyStr,
            String userAgent,
            String clientId,
            String clientVersion,
            String visitorData) {
        HttpURLConnection conn = null;
        try {
            URL url = URI.create(endpoint).toURL();
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("POST");
            conn.setConnectTimeout(7000);
            conn.setReadTimeout(9000);
            conn.setDoOutput(true);
            conn.setRequestProperty("Content-Type", "application/json; charset=UTF-8");
            conn.setRequestProperty("User-Agent", userAgent);
            conn.setRequestProperty("X-YouTube-Client-Name", clientId);
            conn.setRequestProperty("X-YouTube-Client-Version", clientVersion);
            if (visitorData != null && !visitorData.isEmpty()) {
                conn.setRequestProperty("X-Goog-Visitor-Id", visitorData);
            }

            byte[] out = bodyStr.getBytes(StandardCharsets.UTF_8);
            try (OutputStream os = conn.getOutputStream()) {
                os.write(out);
            }

            int code = conn.getResponseCode();
            if (code < 200 || code >= 300) {
                try (InputStream err = conn.getErrorStream()) {
                    // Close error stream if present
                } catch (Exception ignored) {
                }
                return null;
            }

            StringBuilder sb = new StringBuilder();
            try (InputStream is = conn.getInputStream();
                    BufferedReader br = new BufferedReader(new InputStreamReader(is, StandardCharsets.UTF_8))) {
                String line;
                while ((line = br.readLine()) != null) {
                    sb.append(line);
                }
            }
            return sb.toString();
        } catch (Exception ignored) {
            return null;
        } finally {
            if (conn != null)
                conn.disconnect();
        }
    }

    @PluginMethod
    public void getCurrentAudioOutput(PluginCall call) {
        if (audioManager == null) {
            JSObject fallback = createFallbackDevice("phone", "Phone Speaker", "Built-in Speaker", true);
            call.resolve(fallback);
            return;
        }

        JSObject activeDevice = getActiveOutputDevice();
        call.resolve(activeDevice);
    }

    @PluginMethod
    public void getAvailableAudioOutputs(PluginCall call) {
        JSArray devicesList = new JSArray();

        if (audioManager != null) {
            AudioDeviceInfo[] devices = audioManager.getDevices(AudioManager.GET_DEVICES_OUTPUTS);
            for (AudioDeviceInfo dev : devices) {
                JSObject devObj = parseDeviceInfo(dev);
                devicesList.put(devObj);
            }
        }

        if (devicesList.length() == 0) {
            devicesList.put(createFallbackDevice("phone", "Phone Speaker", "Built-in Speaker", true));
        }

        JSObject ret = new JSObject();
        ret.put("devices", devicesList);
        call.resolve(ret);
    }

    private JSObject getActiveOutputDevice() {
        if (audioManager != null) {
            AudioDeviceInfo[] devices = audioManager.getDevices(AudioManager.GET_DEVICES_OUTPUTS);

            // 1. Check for Active External Bluetooth (A2DP, BLE, SCO, Soundbar)
            for (AudioDeviceInfo dev : devices) {
                int type = dev.getType();
                if (type == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP ||
                        type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO ||
                        (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && type == AudioDeviceInfo.TYPE_BLE_HEADSET) ||
                        (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && type == AudioDeviceInfo.TYPE_BLE_SPEAKER) ||
                        (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                                && type == AudioDeviceInfo.TYPE_BLE_BROADCAST)) {
                    return parseDeviceInfo(dev);
                }
            }

            // 2. Check for Wired / USB Headphones
            for (AudioDeviceInfo dev : devices) {
                int type = dev.getType();
                if (type == AudioDeviceInfo.TYPE_WIRED_HEADPHONES ||
                        type == AudioDeviceInfo.TYPE_WIRED_HEADSET ||
                        type == AudioDeviceInfo.TYPE_USB_DEVICE ||
                        type == AudioDeviceInfo.TYPE_USB_HEADSET) {
                    return parseDeviceInfo(dev);
                }
            }

            // 3. Fallback to Built-in Speaker
            for (AudioDeviceInfo dev : devices) {
                if (dev.getType() == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER) {
                    return parseDeviceInfo(dev);
                }
            }
        }

        return createFallbackDevice("phone", "Phone Speaker", "Built-in Speaker", true);
    }

    private JSObject parseDeviceInfo(AudioDeviceInfo dev) {
        JSObject obj = new JSObject();
        int type = dev.getType();
        String rawName = dev.getProductName() != null ? dev.getProductName().toString().trim() : "";
        String typeName;
        String displayType;
        String finalName;

        if (type == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP || type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO) {
            typeName = "bluetooth";
            displayType = "Bluetooth • Active";
            finalName = !rawName.isEmpty() ? rawName : "Bluetooth Audio Device";
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
                (type == AudioDeviceInfo.TYPE_BLE_HEADSET || type == AudioDeviceInfo.TYPE_BLE_SPEAKER
                        || (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                                && type == AudioDeviceInfo.TYPE_BLE_BROADCAST))) {
            typeName = "ble";
            displayType = "BLE Audio • Active";
            finalName = !rawName.isEmpty() ? rawName : "BLE Audio Device";
        } else if (type == AudioDeviceInfo.TYPE_WIRED_HEADPHONES || type == AudioDeviceInfo.TYPE_WIRED_HEADSET) {
            typeName = "wired";
            displayType = "Wired Audio • Active";
            finalName = !rawName.isEmpty() ? rawName : "Wired Headphones";
        } else if (type == AudioDeviceInfo.TYPE_USB_DEVICE || type == AudioDeviceInfo.TYPE_USB_HEADSET) {
            typeName = "usb";
            displayType = "USB Audio • Active";
            finalName = !rawName.isEmpty() ? rawName : "USB Audio Device";
        } else {
            typeName = "internal";
            displayType = "Built-in Speaker";
            finalName = "Phone Speaker";
        }

        obj.put("id", String.valueOf(dev.getId()));
        obj.put("type", typeName);
        obj.put("displayType", displayType);
        obj.put("name", finalName);
        obj.put("isConnected", true);
        obj.put("isActive", true);
        return obj;
    }

    private JSObject createFallbackDevice(String type, String name, String displayType, boolean isActive) {
        JSObject obj = new JSObject();
        obj.put("id", "default");
        obj.put("type", type);
        obj.put("name", name);
        obj.put("displayType", displayType);
        obj.put("isConnected", true);
        obj.put("isActive", isActive);
        return obj;
    }

    private void notifyAudioOutputChanged() {
        JSObject activeDev = getActiveOutputDevice();
        notifyListeners("audioOutputChanged", activeDev);
    }

    @Override
    protected void handleOnDestroy() {
        super.handleOnDestroy();
        Context context = getContext();
        if (noisyReceiver != null && context != null) {
            try {
                context.unregisterReceiver(noisyReceiver);
            } catch (Exception ignored) {
            }
        }
        if (audioManager != null && audioDeviceCallback != null) {
            try {
                audioManager.unregisterAudioDeviceCallback(audioDeviceCallback);
            } catch (Exception ignored) {
            }
        }
    }
}
