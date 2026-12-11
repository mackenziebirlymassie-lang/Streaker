# Streaker

Habit and focus heatmap tracker built as a lightweight web app and packaged for Android via WebView.

## Run locally

Serve the root directory over HTTP:

```bash
python3 -m http.server 8080
```

Open `http://localhost:8080`.

## Android APK build

The Android wrapper lives in `android/` and is built automatically via `.github/workflows/build-apk.yml`.

```bash
cd android && ./gradlew assembleDebug
```

## Structure

- `index.html`, `style.css`, `app.js` — Core web UI and heatmap logic
- `fonts/` — Bundled local `.woff2` fonts (`Plus Jakarta Sans`, `Playfair Display Italic`)
- `android/` — Android WebView wrapper and `ApkFileProvider`
