import { SmartSpectraSDK, breathingMetrics } from '@smartspectra/node-sdk/renderer';
import { decodeMetrics } from '@smartspectra/node-sdk/messages';

const $ = (id) => document.getElementById(id);

const el = {
  video: $('camera-preview'),
  placeholder: $('camera-placeholder'),
  cameraIndicator: $('camera-indicator'),
  readinessButton: $('readiness-button'),
  startButton: $('start-button'),
  stopButton: $('stop-button'),
  breathingRate: $('breathing-rate'),
  rateDescription: $('rate-description'),
  confidence: $('confidence'),
  confidenceDescription: $('confidence-description'),
  signalStatus: $('signal-status'),
  signalDescription: $('signal-description'),
  chestSamples: $('chest-samples'),
  abdomenSamples: $('abdomen-samples'),
  sessionStatus: $('session-status'),
  statusMessage: $('status-message'),
  sessionIndicator: $('session-indicator'),
  readinessResult: $('readiness-result'),
  readinessReason: $('readiness-reason')
};

let sdk = null;
let cameraStream = null;
let running = false;
let starting = false;
let needsReset = false;

function status(title, message, state = 'IDLE') {
  el.sessionStatus.textContent = title;
  el.statusMessage.textContent = message;
  el.sessionIndicator.textContent = state;
}

function buttons() {
  el.startButton.disabled = starting || running;
  el.readinessButton.disabled = starting || running;
  el.stopButton.disabled = !running;
}

function getConfig() {
  if (window.__BREATHE_CONFIG__?.apiKey) {
    return Promise.resolve(window.__BREATHE_CONFIG__);
  }

  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      reject(new Error('Timed out waiting for SmartSpectra configuration.'));
    }, 10000);

    window.addEventListener('breathe-config-ready', () => {
      clearTimeout(timeout);
      resolve(window.__BREATHE_CONFIG__);
    }, { once: true });
  });
}

function releaseCamera() {
  if (cameraStream) {
    cameraStream.getTracks().forEach((track) => track.stop());
    cameraStream = null;
  }

  el.video.pause();
  el.video.srcObject = null;
  el.placeholder.classList.remove('hidden');
  el.cameraIndicator.textContent = 'Camera disconnected';
}

function createSdk(apiKey) {
  if (sdk) return;

  sdk = new SmartSpectraSDK({
    apiKey,
    requestedMetrics: [...breathingMetrics],
    enableTelemetry: false,
    logLevel: 0
  });

  sdk.on('streamAvailable', (stream) => {
    el.video.srcObject = stream;
    el.video.play().catch(console.error);
    el.placeholder.classList.add('hidden');
    el.cameraIndicator.textContent = 'Camera connected';
  });

  sdk.on('processingStatus', (value) => {
    const message = typeof value === 'string'
      ? value
      : JSON.stringify(value);

    el.signalStatus.textContent = message;
    el.signalDescription.textContent =
      'Processing status reported by SmartSpectra.';
  });

  sdk.on('validationStatus', (code, timestampUs, hint) => {
    el.signalStatus.textContent = `Validation ${code}`;
    el.signalDescription.textContent =
      hint || `Validation status code: ${code}`;

    status(
      'Camera validation update',
      hint || `Validation code: ${code}`,
      'VALIDATING'
    );
  });

  sdk.on('metrics', (buffer) => {
    try {
      updateMetrics(decodeMetrics(buffer));
    } catch (error) {
      console.error('Metric decoding failed:', error);
    }
  });

  sdk.on('error', (code, message, retryable) => {
    const detail =
      `${message} (code: ${code}${retryable ? ', retryable' : ''})`;

    console.error('SmartSpectra error:', {
      code,
      message,
      retryable
    });

    if (code === 14) {
      running = false;
      needsReset = true;
      releaseCamera();
      buttons();
    }

    el.signalStatus.textContent = 'SDK error';
    el.signalDescription.textContent = detail;
    status('SmartSpectra error', detail, 'ERROR');
  });
}

function updateMetrics(metrics) {
  const breathing = metrics?.breathing;
  if (!breathing) return;

  const rates = breathing.rate || [];
  const latest = rates.length
    ? rates[rates.length - 1]
    : null;

  if (latest && Number.isFinite(Number(latest.value))) {
    el.breathingRate.textContent =
      Number(latest.value).toFixed(1);

    el.rateDescription.textContent =
      latest.stable === true
        ? 'The SDK reports a stable measurement.'
        : latest.stable === false
          ? 'The SDK has not marked this measurement stable.'
          : 'Measurement received; stability not supplied.';
  }

  if (latest && Number.isFinite(Number(latest.confidence))) {
    el.confidence.textContent =
      Number(latest.confidence).toFixed(0);

    el.confidenceDescription.textContent =
      'Confidence reported by SmartSpectra.';
  }

  el.chestSamples.textContent =
    String((breathing.upperTrace || []).length);

  el.abdomenSamples.textContent =
    String((breathing.lowerTrace || []).length);

  if (latest) {
    el.signalStatus.textContent =
      latest.stable === true
        ? 'Stable measurement'
        : 'Measurement received';

    el.signalDescription.textContent =
      'Actual breathing data received from SmartSpectra.';
  }
}

function checkReadiness() {
  el.readinessResult.textContent =
    'Renderer readiness check unavailable';

  el.readinessReason.textContent =
    'Start a session to receive camera validation and processing feedback.';

  status(
    'Ready for camera testing',
    'Start a session to check camera processing.',
    'READY'
  );
}

async function startSession() {
  if (starting || running) return;

  starting = true;
  buttons();

  try {
    status(
      'Preparing session',
      'Initializing SmartSpectra and requesting camera access.',
      'STARTING'
    );

    const config = await getConfig();

    if (!config?.apiKey) {
      throw new Error('SmartSpectra API key is missing.');
    }

    createSdk(config.apiKey);

    if (needsReset) {
      status(
        'Resetting SDK',
        'Recovering the previous processing session.',
        'RESETTING'
      );

      await sdk.reset();
      needsReset = false;
    }

    cameraStream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        width: { ideal: 640 },
        height: { ideal: 480 },
        frameRate: { ideal: 30 }
      }
    });

    const track = cameraStream.getVideoTracks()[0];

    if (!track) {
      throw new Error('No video track was found in the camera stream.');
    }

    const settings = track.getSettings();

    console.log('Camera settings:', settings);

    const actualRate = Number.isFinite(settings.frameRate)
      ? `${settings.frameRate} FPS`
      : 'frame rate not reported';

    const actualResolution =
      `${settings.width || 'unknown'} × ${settings.height || 'unknown'}`;

    el.cameraIndicator.textContent =
      `Camera: ${actualResolution} | ${actualRate}`;

    el.video.srcObject = cameraStream;
    await el.video.play();

    el.placeholder.classList.add('hidden');

    sdk.useMediaStream(cameraStream);

    status(
      'Starting SmartSpectra',
      `Camera: ${actualResolution}, ${actualRate}. Waiting for SDK processing.`,
      'STARTING'
    );

    await sdk.start();

    running = true;

    status(
      'Session started',
      `Camera: ${actualResolution}, ${actualRate}. Waiting for actual measurements.`,
      'LIVE'
    );

  } catch (error) {
    console.error('Session start failed:', error);
    releaseCamera();

    status(
      'Could not start session',
      error.message || String(error),
      'ERROR'
    );

  } finally {
    starting = false;
    buttons();
  }
}

async function stopSession() {
  if (!sdk || (!running && !starting)) return;

  try {
    await sdk.stop();
    running = false;
    needsReset = false;
    releaseCamera();

    status(
      'Session stopped',
      'Camera processing has stopped.',
      'STOPPED'
    );

  } catch (error) {
    console.error('Session stop failed:', error);

    status(
      'Could not stop session',
      error.message || String(error),
      'ERROR'
    );

  } finally {
    buttons();
  }
}

el.readinessButton.addEventListener('click', checkReadiness);
el.startButton.addEventListener('click', startSession);
el.stopButton.addEventListener('click', stopSession);

window.addEventListener('beforeunload', () => {
  releaseCamera();

  if (sdk) {
    try {
      sdk.destroy();
    } catch (error) {
      console.error('SDK cleanup failed:', error);
    }
  }
});

buttons();

status(
  'Ready to begin',
  'Start a session to connect your camera and SmartSpectra.'
);
