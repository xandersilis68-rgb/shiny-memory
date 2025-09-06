# Volleyball Analysis — Advanced (ES Modules, Browser-Only)

This build extends the baseline with:
- Court line detection & perspective warp (OpenCV.js, dynamically loaded)
- Tiny TF.js **ball CNN** (32×32) to verify ball candidates
- Appearance-aided multi-person tracking (MobileNet embedding)
- Assistant with optional **local LLM** adapter (off by default). A tiny `models/tiny-llm.gguf` is included as a demo asset; it **won't run** without a separate Web LLM runtime (see below).

## Quick Start
1. Serve over **HTTPS** (required for webcam). GitHub Pages works great.
2. Open `index.html`.
3. Click **Start Webcam** or **Upload Video**.
4. Use **Resolution/Stride/Backend** controls to tune performance.
5. Toggle **Court Warp** to load OpenCV.js and estimate lines (identity homography by default; extend in `court.js`).
6. Enable **Auto-Clips** to capture highlights with pre/post roll.
7. Right panel: **Assistant** shows on-device tips; Local LLM toggle requires a compatible loader.

## Notes on Models
- **Pose**: MoveNet Lightning → BlazePose fallback via `@tensorflow-models/pose-detection` CDN.
- **Ball CNN**: tiny TF.js layers model in `models/ball-cnn.json` + weights. Used as a verification step (heuristic proposals are filtered).
- **Re-ID**: uses MobileNetV2 feature map (public TFJS URL). If unavailable, falls back gracefully to position-only.
- **Local LLM**: included `tiny-llm.gguf` is a placeholder demo. To actually run a model in-browser, integrate a runtime like [WebLLM](https://github.com/mlc-ai/web-llm) or a WebAssembly build of `llama.cpp`, then wire to `window.webllm.generate()`.

## Built-in Verification
On stream start:
- Confirm TF.js + Pose-Detection presence
- Init detector (MoveNet → BlazePose)
- Check rVFC (polyfilled)
- Check MediaRecorder (warn if missing)

## Export/Import JSON Schema
```json
{
  "$schema": "https://example.com/volley.schema.v1.json",
  "title": "Volleyball Analysis Event Export v1",
  "type": "object",
  "properties": {
    "schema": { "const": "volley.analysis.events.v1" },
    "createdAt": { "type": "string", "format": "date-time" },
    "teams": { "type": "object", "properties": { "A": {"type":"string"}, "B":{"type":"string"} } },
    "events": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "id": {"type":"string"},
          "ts": {"type":"integer"},
          "playerId": {"type":"integer"},
          "team": {"type":["string","null"]},
          "type": {"type":"string","enum":["serve","spike","block","set","dig"]},
          "confidence": {"type":"number"},
          "ballPath": {"type":"array","items":{"type":"object","properties":{"x":{"type":"number"},"y":{"type":"number"}}}}
        },
        "required": ["id","ts","playerId","type","confidence"]
      }
    }
  },
  "required": ["schema","createdAt","events"]
}
```

## Deployment (GitHub Pages)
- Push these files to a repo root.
- Enable **Settings → Pages → Deploy from branch** (root).
- Open the provided HTTPS URL.

## Troubleshooting
- **OpenCV.js not loading**: ensure internet access; it's loaded dynamically when **Court Warp** is toggled.
- **Local LLM toggle**: needs a loader; otherwise you’ll see a fallback message.
- **Low FPS**: use 360p, stride ≥ 3, try `wasm` backend.
- **Recorder unsupported**: use analysis without clips. UI will display a persistent error.

## Privacy
All processing is local by default. If you wire a cloud adapter, summaries and prompts will leave the device.
