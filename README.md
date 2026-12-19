# Breathe & Focus

A desktop wellness and technology demonstration built with Electron and the SmartSpectra SDK. Breathe & Focus combines a camera-based breathing-signal experience with a separate guided breathing exercise. The camera experience displays a live preview and presents breathing measurements and signal feedback when the SDK provides them.

> **Important:** Breathe & Focus is not a medical device. Guided breathing is a general wellness exercise, and camera-based measurements depend on camera conditions and SDK output. Neither should be used for diagnosis or treatment.

## Features

### Guided breathing exercise

- Independent guided breathing session that does not require camera access or SmartSpectra processing.
- Animated visual pacing: 4 seconds to inhale and 6 seconds to exhale, with no breath holds.
- Two-minute session countdown.
- Start, pause, resume, and stop/reset controls.
- On-screen wellness guidance to breathe comfortably and stop if dizziness or discomfort occurs.

The guided exercise provides pacing cues only. It does not detect, measure, or verify the user's actual breathing.

### Camera-based experience

- Electron desktop application with a dedicated main and renderer process.
- Live camera preview with start, stop, and device-readiness controls.
- SmartSpectra SDK integration for breathing metrics and processing events.
- Display of breathing rate, measurement confidence, chest and abdominal sample counts, and signal status when data is available.
- Camera validation and SDK error feedback.
- Diagnostic logging for SDK events, frame submission, camera settings, and preview frame timing.
- Independent camera test pages for manual performance checks.

## Technology

- Electron
- JavaScript, HTML, and CSS
- SmartSpectra Node SDK
- esbuild
- dotenv

## Requirements

- Windows, macOS, or Linux desktop environment supported by Electron.
- Node.js and npm.
- A compatible camera for the camera-based experience.
- A valid SmartSpectra API key for SDK functionality.

The current camera capture request targets an ideal resolution of 1280 × 720 and an ideal frame rate of 30 FPS. Actual negotiated settings depend on the camera, drivers, operating system, and SDK processing requirements. The guided breathing exercise can be used independently of the camera and API key.

## Getting started

### 1. Clone the repository

```bash
git clone https://github.com/cybertraining07/Breathe-and-Focus.git
cd Breathe-and-Focus
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure the API key

Copy the example environment file:

**PowerShell**
```powershell
Copy-Item .env.example .env
```

Open `.env` and replace the placeholder with your SmartSpectra API key:

```env
SMARTSPECTRA_API_KEY=your_actual_api_key
```

Keep the `.env` file private. It is excluded from Git by `.gitignore`. Do not commit or publish your API key.

The guided breathing exercise does not require this API key.

### 4. Start the application

```bash
npm start
```

The start command builds the renderer bundle and launches the Electron application.

## Development commands

| Command | Purpose |
| --- | --- |
| `npm start` | Build the renderer bundle and launch the desktop app |
| `npm run build` | Bundle the renderer with esbuild |
| `npm test` | Run the main-process JavaScript syntax check and build the renderer bundle |

Note: `npm test` currently performs a syntax check and build; it is not a unit-test suite.

## Camera diagnostics

The repository includes standalone diagnostic pages:

- `camera-test.html` — requests a camera stream, reports negotiated camera capabilities and settings, and measures delivered frames.
- `camera-fps.html` — independently measures camera preview frame delivery over a timed interval.
- `reports/webcam/webcamtests-results.md` — records an external webcam benchmark for reference.

The renderer also records diagnostic events such as camera capabilities, negotiated settings, preview frame intervals, SDK frame-submission results, processing states, and validation feedback. Diagnostic output is written to the application console and, for main-process events, to `diagnostics.log`.

### External webcam benchmark

An external test of the integrated webcam on December 18, 2026, reported:

| Measurement | Result |
| --- | --- |
| Resolution | 1920 × 1080 (FHD) |
| Frame rate | 20 FPS |
| Megapixels | 2.07 MP |
| Aspect ratio | 1.78 |
| Quality rating | 853 |

These figures describe the external webcam test only. They are not a measurement of sustained application or SmartSpectra processing performance. See the full [webcam benchmark report](reports/webcam/webcamtests-results.md).

## Application Screenshots

### Guided Breathing Exercise

The independent guided breathing feature provides a visual breathing pace with a 4-second inhale and 6-second exhale cycle, plus a 2-minute countdown.

![Breathe and Focus guided breathing interface](reports/webcam/main-interface.png)

The exercise operates independently of the SmartSpectra camera measurement pipeline.
## Current limitations

- Camera performance varies by device, lighting, drivers, and system load.
- The requested camera resolution and frame rate are ideal constraints; the browser/Electron camera stack negotiates the actual settings.
- Breathing rate and confidence remain unavailable until the SDK supplies measurements.
- The guided breathing exercise provides timed visual instructions; it does not measure actual breathing.
- The current device reports no built-in microphone or speaker in the external webcam benchmark. The app currently requests video only (`audio: false`).
- The device-readiness control currently provides a session-start prompt; live camera validation is received after a session begins.
- This project does not provide medical advice or clinically validated measurements.

## Repository structure

```text
Breathe-and-Focus/
├── index.html
├── styles.css
├── breathing.js
├── main.cjs
├── renderer.js
├── camera-test.html
├── camera-fps.html
├── .env.example
├── package.json
└── reports/
    └── webcam/
        ├── main-interface.png
        └── webcamtests-results.md```

## Security and privacy notes

- Electron renderer context isolation is enabled and Node.js integration is disabled.
- Camera permission is handled by the Electron main process for the local application.
- Camera access is requested when a camera session is started.
- The app requests video without audio.
- The guided breathing exercise runs locally in the renderer and does not request camera access.
- Keep API credentials in the local `.env` file and never commit secrets.

Review the SmartSpectra SDK's own data-handling and privacy documentation before using it with sensitive environments or users.

## License

This repository currently declares the ISC license in `package.json`.
