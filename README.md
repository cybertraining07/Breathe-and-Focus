# Breathe & Focus

**Pause. Breathe. Refocus.**

Breathe & Focus is a desktop wellness demonstration built with Electron and the SmartSpectra SDK. It combines a camera-based breathing-signal experience with an independent guided breathing exercise.

The application demonstrates how SmartSpectra can provide breathing-related measurements and signal feedback through a desktop application.

> **Important:** Breathe & Focus is not a medical device. It is intended for general wellness and technology demonstration purposes only. Measurements are not intended for medical diagnosis or treatment.

## Features

### 1. Camera-based breathing experience

- Electron desktop application.
- Live camera preview.
- SmartSpectra SDK integration.
- Breathing-rate measurements when available.
- Measurement confidence feedback.
- Chest and abdominal sample information.
- Camera validation and processing status.
- SDK error feedback.
- Camera and SDK diagnostic logging.

### 2. Guided breathing exercise

- Independent guided breathing session.
- Four-second inhale and six-second exhale.
- No breath holds.
- Two-minute countdown.
- Start, pause, resume, and stop controls.
- Visual breathing guidance.

The guided exercise operates independently of camera measurements and does not detect or verify the user's actual breathing.

## Technology

- Electron
- JavaScript, HTML, and CSS
- SmartSpectra Node SDK
- esbuild
- dotenv

## Camera configuration and performance

The application uses the following camera capture configuration:

| Setting | Value |
|---|---|
| Resolution | 640 × 480 |
| Width constraint | Exact |
| Height constraint | Exact |
| Target frame rate | 30 FPS |
| Minimum requested frame rate | 27 FPS |

### SmartSpectra frame-rate issue resolved

During development, the application encountered SmartSpectra error 14:

`SmartSpectra stopped because the frame rate stayed too low to measure reliably.`

Testing identified that the original 1280 × 720 camera configuration was unsuitable for reliable frame delivery through the Electron SDK pipeline on the tested system.

The camera capture request was changed to 640 × 480.

After this change, the application successfully started a SmartSpectra session and produced a stable breathing-rate measurement.

A successful test produced:

| Measurement | Observed result |
|---|---|
| Camera preview | 640 × 480 |
| Camera preview frame rate | 30 FPS |
| Breathing rate | 16.7 breaths/min |
| Measurement confidence | 59% |
| Measurement stability | Stable |
| Validation | 0 — Hold still and record |

These are observed demonstration results, not guaranteed performance across all devices.

## Requirements

- Windows, macOS, or Linux desktop environment supported by Electron.
- Node.js and npm.
- Compatible camera for the camera-based experience.
- Valid SmartSpectra API key for SDK functionality.

The guided breathing exercise can be used independently of the camera and SmartSpectra API key.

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

### 3. Configure your SmartSpectra API key

Copy the example environment file.

**PowerShell:**

```powershell
Copy-Item .env.example .env
```

Open `.env` and replace the placeholder:

```env
SMARTSPECTRA_API_KEY=your_actual_api_key
```

Keep `.env` private. It is excluded from Git through `.gitignore`.

**Never commit or publish your API key.**

### 4. Start the application

```bash
npm start
```

The start command builds the renderer bundle and launches the Electron application.

## Development commands

| Command | Purpose |
|---|---|
| `npm start` | Build and launch the application |
| `npm run build` | Build the renderer bundle |
| `npm test` | Run the main-process syntax check and renderer build |

Note: `npm test` currently performs a syntax check and build. It is not a comprehensive automated unit-test suite.

## Camera diagnostics

The repository includes standalone camera diagnostic pages:

- `camera-test.html` — tests camera access, negotiated settings, and delivered frames.
- `camera-fps.html` — independently measures camera preview frame delivery.
- `reports/webcam/webcamtests-results.md` — records an external webcam benchmark.

The application also records diagnostic events related to camera settings, preview frame timing, SDK frame submission, processing states, and validation feedback.

Diagnostic output is written to the application console and, for main-process events, `diagnostics.log`.

## Application screenshot

### Guided breathing exercise

The guided breathing feature provides a visual breathing pace with a four-second inhale and six-second exhale cycle.

![Breathe and Focus guided breathing interface](reports/webcam/main-interface.png)

## Current limitations

- Camera performance can vary with hardware, operating system, drivers, lighting, and system load.
- Camera measurements depend on suitable positioning and signal quality.
- Breathing-rate measurements and confidence are displayed when the SDK provides them.
- A stable measurement is not guaranteed in every session.
- The guided breathing exercise provides visual pacing only.
- The application currently requests video without audio (`audio: false`).
- Device readiness feedback is provided through the camera session and SDK validation process.
- This application does not provide medical advice or clinically validated measurements.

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
        └── webcamtests-results.md
```

## Security and privacy

- SmartSpectra SDK telemetry is enabled in the current configuration. Review Presage's SDK documentation for details about telemetry collection and transmission.
- Camera frames are submitted to the SmartSpectra SDK for breathing-signal processing. The application does not intentionally save or record raw camera frames.
- Diagnostic logs may contain SDK status, camera performance information, timestamps, and error details. Review these logs before sharing them publicly.

- Electron context isolation is enabled.
- Node.js integration is disabled in the renderer.
- Camera access is requested when a camera session is started.
- The application requests video without audio.
- The guided breathing exercise runs independently of camera access.
- API credentials belong in the local `.env` file.
- The `.env` file is excluded from Git.

Review the SmartSpectra SDK's own privacy and data-handling documentation before using the application with sensitive environments or users.

## License

This repository currently declares the ISC license in `package.json`.
