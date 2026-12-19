(() => {
  const circle = document.getElementById('breathing-orb');
  const phaseLabel = document.getElementById('breathing-phase');
  const timerLabel = document.getElementById('breathing-timer');
  const instruction = document.getElementById('breathing-instruction');
  const startButton = document.getElementById('breathing-start');
  const pauseButton = document.getElementById('breathing-pause');
  const stopButton = document.getElementById('breathing-stop');

  if (!circle || !phaseLabel || !timerLabel ||
      !instruction || !startButton || !pauseButton || !stopButton) {
    console.error('Guided breathing elements could not be found.');
    return;
  }

  const SESSION_LENGTH = 2 * 60 * 1000;
  const INHALE_LENGTH = 4000;
  const CYCLE_LENGTH = 10000;

  let elapsedBeforePause = 0;
  let startedAt = 0;
  let intervalId = null;
  let running = false;
  let currentPhase = '';

  function formatTime(milliseconds) {
    const seconds = Math.ceil(milliseconds / 1000);
    const minutes = Math.floor(seconds / 60);
    const remainder = seconds % 60;
    return `${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`;
  }

  function setPhase(phase) {
    if (phase === currentPhase) return;

    currentPhase = phase;
    circle.classList.remove('inhale', 'exhale');

    if (phase === 'inhale') {
      phaseLabel.textContent = 'Breathe in';
      instruction.textContent = 'Gently breathe in through your nose.';
      circle.style.transitionDuration = '4s';
      circle.classList.add('inhale');
    } else {
      phaseLabel.textContent = 'Breathe out';
      instruction.textContent = 'Slowly and comfortably breathe out.';
      circle.style.transitionDuration = '6s';
      circle.classList.add('exhale');
    }
  }

  function update() {
    const elapsed = elapsedBeforePause + (Date.now() - startedAt);
    const remaining = Math.max(0, SESSION_LENGTH - elapsed);

    timerLabel.textContent = formatTime(remaining);

    const cyclePosition = elapsed % CYCLE_LENGTH;
    setPhase(cyclePosition < INHALE_LENGTH ? 'inhale' : 'exhale');

    if (remaining <= 0) {
      clearInterval(intervalId);
      intervalId = null;
      running = false;
      elapsedBeforePause = SESSION_LENGTH;
      timerLabel.textContent = '00:00';
      phaseLabel.textContent = 'Session complete';
      instruction.textContent = 'Take a moment and return to your natural breathing.';
      circle.classList.remove('inhale', 'exhale');
      circle.classList.add('complete');
      startButton.disabled = false;
      startButton.textContent = 'Start again';
      pauseButton.disabled = true;
      stopButton.disabled = true;
    }
  }

  function start() {
    if (running) return;

    if (elapsedBeforePause >= SESSION_LENGTH) {
      elapsedBeforePause = 0;
      currentPhase = '';
      circle.classList.remove('complete');
    }

    startedAt = Date.now();
    running = true;

    startButton.disabled = true;
    pauseButton.disabled = false;
    pauseButton.textContent = 'Pause';
    stopButton.disabled = false;

    update();
    intervalId = setInterval(update, 100);
  }

  function pause() {
    if (!running) return;

    elapsedBeforePause += Date.now() - startedAt;
    clearInterval(intervalId);
    intervalId = null;
    running = false;

    startButton.disabled = false;
    startButton.textContent = 'Resume';
    pauseButton.disabled = true;
    instruction.textContent = 'Paused. Resume whenever you are ready.';
  }

  function stop() {
    clearInterval(intervalId);
    intervalId = null;
    running = false;
    elapsedBeforePause = 0;
    currentPhase = '';

    circle.classList.remove('inhale', 'exhale', 'complete');
    circle.style.transitionDuration = '0.5s';

    phaseLabel.textContent = 'Ready';
    timerLabel.textContent = '02:00';
    instruction.textContent = 'Follow the circle at a comfortable pace.';

    startButton.disabled = false;
    startButton.textContent = 'Start exercise';
    pauseButton.disabled = true;
    pauseButton.textContent = 'Pause';
    stopButton.disabled = true;
  }

  startButton.addEventListener('click', start);
  pauseButton.addEventListener('click', pause);
  stopButton.addEventListener('click', stop);

  stop();
})();
