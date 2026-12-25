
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

const PROCESSING_STATES = {
  0: 'Uninitialized',
  1: 'Idle',
  2: 'Starting',
  3: 'Running',
  4: 'Stopping',
  5: 'Error'
};

const VALIDATION_CODES = {
  0: 'OK',
  1: 'No face found',
  2: 'Multiple faces found',
  3: 'Face not centered',
  4: 'Face size out of range',
  5: 'Too dark',
  6: 'Too bright',
  7: 'Chest not visible',
  10: 'Camera tuning',
  11: 'Frame rate too low',
  12: 'Excessive motion',
  13: 'Face too close',
  14: 'Face too far',
  15: 'Face too high',
  16: 'Face too low',
  17: 'Face not forward'
};

let sdk = null;
let cameraStream = null;
let running = false;
let starting = false;
let needsReset = false;

let diagnosticStart = 0;
let eventSequence = 0;
let framesSentTrue = 0;
let framesSentFalse = 0;
let lastFrameTimestamp = null;
let lastProcessingStatus = null;
let lastValidationCode = null;

let frameTimestampSamples = [];
let frameIntervalSamples = [];

// Independent camera-preview frame-rate diagnostics.
let previewFrameCallbackId = null;
let previewFrameCount = 0;
let previewLastFrameTime = null;
let previewFrameIntervals = [];

function logEvent(name, details = {}) {
  const elapsed = diagnosticStart
    ? ((performance.now() - diagnosticStart) / 1000).toFixed(2)
    : '0.00';

  eventSequence++;

  let serializedDetails;

  try {
    serializedDetails = JSON.stringify(details, (_key, value) =>
      typeof value === 'bigint' ? value.toString() : value
    );
  } catch (error) {
    serializedDetails = String(details);
  }

  console.log(
    `[SDK TRACE #${eventSequence} +${elapsed}s] ${name} ${serializedDetails}`
  );
}

function resetDiagnostics() {
  diagnosticStart = performance.now();
  eventSequence = 0;
  framesSentTrue = 0;
  framesSentFalse = 0;
  lastFrameTimestamp = null;
  lastProcessingStatus = null;
  lastValidationCode = null;

  frameTimestampSamples = [];
  frameIntervalSamples = [];

  console.clear();

  console.log('======================================');
  console.log('BREATHE & FOCUS - SDK DIAGNOSTICS');
  console.log('======================================');

  logEvent('Diagnostic session initialized');
}

// Independently measures frames presented by the camera preview.
function stopPreviewFrameMonitor() {
  if (
    previewFrameCallbackId !== null &&
    typeof el.video.cancelVideoFrameCallback === 'function'
  ) {
    el.video.cancelVideoFrameCallback(previewFrameCallbackId);
  }

  previewFrameCallbackId = null;
  previewFrameCount = 0;
  previewLastFrameTime = null;
  previewFrameIntervals = [];

  logEvent('Preview frame monitor stopped');
}

function startPreviewFrameMonitor() {
  stopPreviewFrameMonitor();

  if (typeof el.video.requestVideoFrameCallback !== 'function') {
    logEvent('PREVIEW MONITOR UNAVAILABLE', {
      reason: 'requestVideoFrameCallback is not supported'
    });
    return;
  }

  function onVideoFrame(now) {
    if (!cameraStream || el.video.paused) {
      previewFrameCallbackId = null;
      return;
    }

    if (previewLastFrameTime !== null) {
      previewFrameIntervals.push(now - previewLastFrameTime);
    }

    previewLastFrameTime = now;
    previewFrameCount++;

    if (previewFrameIntervals.length >= 30) {
      const samples = previewFrameIntervals.splice(0, 30);

      const average =
        samples.reduce((sum, value) => sum + value, 0) / samples.length;

      logEvent('PREVIEW FRAME TIMING', {
        framesObserved: previewFrameCount,
        fps: Number((1000 / average).toFixed(2)),
        averageIntervalMs: Number(average.toFixed(2)),
        minIntervalMs: Number(Math.min(...samples).toFixed(2)),
        maxIntervalMs: Number(Math.max(...samples).toFixed(2))
      });
    }

    previewFrameCallbackId =
      el.video.requestVideoFrameCallback(onVideoFrame);
  }

  previewFrameCallbackId =
    el.video.requestVideoFrameCallback(onVideoFrame);

  logEvent('Preview frame monitor started');
}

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

    window.addEventListener(
      'breathe-config-ready',
      () => {
        clearTimeout(timeout);
        resolve(window.__BREATHE_CONFIG__);
      },
      { once: true }
    );
  });
}

function releaseCamera() {
  stopPreviewFrameMonitor();

  if (cameraStream) {
    cameraStream.getTracks().forEach((track) => track.stop());
    cameraStream = null;
  }

  el.video.pause();
  el.video.srcObject = null;
  el.placeholder.classList.remove('hidden');
  el.cameraIndicator.textContent = 'Camera disconnected';

  logEvent('Camera released');
}

function createSdk(apiKey) {
  if (sdk) return;

  logEvent('Creating SmartSpectra renderer SDK');

  sdk = new SmartSpectraSDK({
    apiKey,
    requestedMetrics: [...breathingMetrics],
    enableTelemetry: true,
    logLevel: 0
  });

  sdk.on('streamAvailable', (stream) => {
    logEvent('streamAvailable event');

    el.video.srcObject = stream;
    el.video.play().catch(console.error);
    el.placeholder.classList.add('hidden');
    el.cameraIndicator.textContent = 'Camera connected';
  });

  sdk.on('processingStatus', (value) => {
    const state = PROCESSING_STATES[value] || 'Unknown';

    logEvent('processingStatus', {
      value,
      state,
      previousValue: lastProcessingStatus,
      previousState:
        PROCESSING_STATES[lastProcessingStatus] || 'Unknown'
    });

    lastProcessingStatus = value;
      // Restore automatic exposure after SmartSpectra locks camera settings.
    if (
      state.toLowerCase() === 'running' &&
      PROCESSING_STATES[lastProcessingStatus] === state &&
      cameraStream
    ) {
      setTimeout(async () => {
        try {
          const track = cameraStream?.getVideoTracks()[0];

          if (!track) return;

          await track.applyConstraints({
            advanced: [
              { exposureMode: 'continuous' }
            ]
          });

          logEvent('AUTOMATIC EXPOSURE RESTORED AFTER SDK START', {
            exposureMode: track.getSettings().exposureMode,
            exposureTime: track.getSettings().exposureTime,
            frameRate: track.getSettings().frameRate
          });
        } catch (error) {
          logEvent('AUTOMATIC EXPOSURE RESTORE WARNING', {
            message: error.message
          });
        }
      }, 750);
    }

    el.signalStatus.textContent = `${value} - ${state}`;
    el.signalDescription.textContent =
      `SmartSpectra processing state: ${state}.`;

    if (value === 5) {
      console.error('SDK ENTERED PROCESSING ERROR STATE');
    }
  });

    sdk.on('validationStatus', (code, timestampUs, hint) => {
    const description =
      VALIDATION_CODES[code] || 'Unknown validation code';

    const validationMessage = hint || description;

    logEvent('validationStatus', {
      code,
      description,
      hint,
      timestampUs,
      previousCode: lastValidationCode,
      previousDescription:
        VALIDATION_CODES[lastValidationCode] || 'Unknown'
    });

    lastValidationCode = code;

    el.signalStatus.textContent = `Validation ${code}`;
    el.signalDescription.textContent = validationMessage;

    if (code === 7 || code === 16 || code === 11) {
      console.warn('CAMERA VALIDATION WARNING', {
        code,
        description,
        hint: validationMessage
      });
    }

    status(
      'Camera validation update',
      validationMessage,
      'VALIDATING'
    );
  });

  sdk.on('frameSentThrough', (sent, timestampUs) => {
    if (sent) {
      framesSentTrue++;
    } else {
      framesSentFalse++;
    }

    const total = framesSentTrue + framesSentFalse;
    const currentTimestamp = Number(timestampUs);

    let timestampGapUs = null;

    if (Number.isFinite(currentTimestamp)) {
      if (lastFrameTimestamp !== null) {
        timestampGapUs = currentTimestamp - lastFrameTimestamp;

        if (Number.isFinite(timestampGapUs)) {
          frameIntervalSamples.push(timestampGapUs);

          if (frameIntervalSamples.length > 30) {
            frameIntervalSamples.shift();
          }
        }
      }

      lastFrameTimestamp = currentTimestamp;

      frameTimestampSamples.push(currentTimestamp);

      if (frameTimestampSamples.length > 31) {
        frameTimestampSamples.shift();
      }
    }

    if (!sent) {
      logEvent('frameSentThrough returned false', {
        sent,
        timestampUs,
        timestampGapUs,
        framesSentTrue,
        framesSentFalse,
        total
      });
    }

    if (total % 30 === 0) {
      const gaps = frameIntervalSamples;

      const averageGapUs = gaps.length
        ? gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length
        : null;

      const maximumGapUs = gaps.length
        ? Math.max(...gaps)
        : null;

      const minimumGapUs = gaps.length
        ? Math.min(...gaps)
        : null;

      const firstTimestamp = frameTimestampSamples[0];

      const lastTimestamp =
        frameTimestampSamples[frameTimestampSamples.length - 1];

      const rollingFps =
        frameTimestampSamples.length > 1 &&
        lastTimestamp > firstTimestamp
          ? (
              (frameTimestampSamples.length - 1) *
              1000000 /
              (lastTimestamp - firstTimestamp)
            )
          : null;

      logEvent('FRAME TIMING SUMMARY', {
        framesSentTrue,
        framesSentFalse,
        total,
        latestTimestampUs: timestampUs,

        latestGapMs:
          timestampGapUs === null
            ? null
            : Number((timestampGapUs / 1000).toFixed(2)),

        averageGapMs:
          averageGapUs === null
            ? null
            : Number((averageGapUs / 1000).toFixed(2)),

        maximumGapMs:
          maximumGapUs === null
            ? null
            : Number((maximumGapUs / 1000).toFixed(2)),

        minimumGapMs:
          minimumGapUs === null
            ? null
            : Number((minimumGapUs / 1000).toFixed(2)),

        rollingFps:
          rollingFps === null
            ? null
            : Number(rollingFps.toFixed(2))
      });

      frameIntervalSamples = [];
    }
  });

    sdk.on('metrics', (buffer, timestampUs) => {
    try {
      const decoded = decodeMetrics(buffer);
      updateMetrics(decoded);
    } catch (error) {
      console.error('Metric decoding failed:', error);
    }
  });

  sdk.on('error', (code, message, retryable) => {
    const detail =
      `${message} (code: ${code}${retryable ? ', retryable' : ''})`;

    logEvent('SDK ERROR', {
      code,
      message,
      retryable,
      framesSentTrue,
      framesSentFalse,
      lastProcessingStatus,
      processingState:
        PROCESSING_STATES[lastProcessingStatus] || 'Unknown',
      lastValidationCode,
      validationDescription:
        VALIDATION_CODES[lastValidationCode] || 'Unknown'
    });

    console.error('SmartSpectra error:', {
      code,
      message,
      retryable
    });

    console.error('FINAL FRAME COUNTS', {
      framesSentTrue,
      framesSentFalse
    });

    if (code === 14) {
  running = false;
  needsReset = true;

  // Keep the camera stream active so the preview remains visible.
  // The SDK error is reported separately.
  buttons();
}

    el.signalStatus.textContent = 'SDK error';
    el.signalDescription.textContent = detail;

    status('SmartSpectra error', detail, 'ERROR');
  });

  logEvent('SDK event listeners installed');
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

async function checkReadiness() {
  if (starting || running) return;

  starting = true;
  buttons();

  try {
    status(
      'Checking device readiness',
      'Preparing the SmartSpectra device readiness assessment.',
      'CHECKING'
    );

    logEvent('Device readiness check requested');

    const config = await getConfig();

    if (!config?.apiKey) {
      throw new Error('SmartSpectra API key is missing.');
    }

    createSdk(config.apiKey);

    // Release the custom renderer camera before the SDK opens
    // its default camera for the readiness assessment.
    releaseCamera();

    logEvent('Calling sdk.checkDeviceReadiness');

    const result = await sdk.checkDeviceReadiness();

    const verdict = result?.verdict || 'unknown';
    const reason =
      result?.reason ||
      result?.message ||
      'No reason provided by SDK.';

    const checkedAt = new Date().toLocaleString();
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

    el.readinessResult.textContent =
      `Verdict: ${verdict.toUpperCase()}`;

    el.readinessReason.textContent =
      `${reason}\nChecked: ${checkedAt} (${timeZone})`;

    logEvent('DEVICE READINESS RESULT', {
      verdict,
      reason,
      checkedAt,
      timeZone,
      result
    });

    status(
      `Device readiness: ${verdict}`,
      reason,
      verdict === 'ready' ? 'READY' : 'CHECKED'
    );

  } catch (error) {
    logEvent('DEVICE READINESS CHECK FAILED', {
      message: error.message,
      stack: error.stack
    });

    console.error('Device readiness check failed:', error);

    el.readinessResult.textContent = 'Readiness check failed';
    el.readinessReason.textContent =
      error.message || String(error);

    status(
      'Readiness check failed',
      error.message || String(error),
      'ERROR'
    );

  } finally {
    starting = false;
    buttons();

    logEvent('Device readiness routine finished', {
      running,
      starting,
      needsReset
    });
  }
}

async function startSession() {
  if (starting || running) return;

  starting = true;
  buttons();

  resetDiagnostics();

  try {
    status(
      'Preparing session',
      'Initializing SmartSpectra and requesting camera access.',
      'STARTING'
    );

    logEvent('Waiting for application configuration');

    const config = await getConfig();

    if (!config?.apiKey) {
      throw new Error('SmartSpectra API key is missing.');
    }

    createSdk(config.apiKey);

    if (needsReset) {
      logEvent('Resetting previous SDK session');

      status(
        'Resetting SDK',
        'Recovering the previous processing session.',
        'RESETTING'
      );

      await sdk.reset();
      needsReset = false;

      logEvent('SDK reset completed');
    }

    logEvent('Requesting camera access');

      cameraStream = await navigator.mediaDevices.getUserMedia({
  audio: false,
 video: {
  width: { exact: 640 },
  height: { exact: 480 },
  frameRate: { ideal: 30, min: 27 }
}
});

    const track = cameraStream.getVideoTracks()[0];

    if (!track) {
      throw new Error('No video track was found in the camera stream.');
    }
     
         
    // Enable continuous automatic camera exposure.
    try {
      await track.applyConstraints({
        advanced: [
          {
            exposureMode: 'continuous'
          }
        ]
      });

      logEvent('AUTOMATIC EXPOSURE APPLIED', {
        exposureMode: track.getSettings().exposureMode,
        exposureTime: track.getSettings().exposureTime
      });

    } catch (error) {
      logEvent('AUTOMATIC EXPOSURE WARNING', {
        message: error.message
      });
    }

     const settings = track.getSettings();
     const capabilities = track.getCapabilities();

   logEvent('CAMERA CAPABILITIES', {
   settings,
   capabilities
 });
   
   logEvent('CAMERA ZOOM SUPPORT', {
  zoom: capabilities.zoom || 'Zoom not supported',
  currentZoom: track.getSettings().zoom ?? 'Not reported'
});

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

    logEvent('Camera preview playing', {
      videoWidth: el.video.videoWidth,
      videoHeight: el.video.videoHeight,
      readyState: el.video.readyState,
      paused: el.video.paused
    });

    // Measure preview frame rate independently of the SDK.
    startPreviewFrameMonitor();

    logEvent('Calling sdk.useMediaStream');

    sdk.useMediaStream(cameraStream);

    status(
      'Starting SmartSpectra',
      `Camera: ${actualResolution}, ${actualRate}. Waiting for SDK processing.`,
      'STARTING'
    );

    logEvent('Calling sdk.start');

    await sdk.start();

    logEvent('sdk.start resolved', {
      processingStatus: sdk.processingStatus,
      processingState:
        PROCESSING_STATES[sdk.processingStatus] || 'Unknown'
    });

    running = true;

    status(
      'Session started',
      `Camera: ${actualResolution}, ${actualRate}. Waiting for actual measurements.`,
      'LIVE'
    );

  } catch (error) {
    logEvent('SESSION START FAILED', {
      message: error.message,
      stack: error.stack
    });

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

    logEvent('Start-session routine finished', {
      running,
      starting,
      needsReset
    });
  }
}

async function stopSession() {
  if (!sdk || (!running && !starting)) return;

  logEvent('Stop session requested');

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

    logEvent('SDK stop completed');

  } catch (error) {
    logEvent('SDK stop failed', {
      message: error.message,
      stack: error.stack
    });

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
  logEvent('Application unloading');

  releaseCamera();

  if (sdk) {
    try {
      sdk.destroy();
      logEvent('SDK destroy requested');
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
