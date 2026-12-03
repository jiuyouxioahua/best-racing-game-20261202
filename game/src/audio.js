// Synthesised sound: no audio files, everything is a WebAudio oscillator or
// filtered noise built at run time, so the game stays a handful of static
// files. Engine hum follows speed, the countdown beeps, a skid hisses, and
// the finish plays a short fanfare. Silent when audio is unavailable.

/** Make the sound engine. Nothing plays until `unlock` runs on a gesture. */
export function createAudio() {
  let context = null;
  let engineOsc = null;
  let engineGain = null;
  let skidSource = null;
  let skidGain = null;
  let muted = false;

  function ensure() {
    if (context) return true;
    try {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return false;
      context = new Ctor();
    } catch {
      return false;
    }
    // The engine: two detuned saws through a low-pass, pitch follows speed.
    engineOsc = context.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 60;
    const engineOsc2 = context.createOscillator();
    engineOsc2.type = 'sawtooth';
    engineOsc2.frequency.value = 61;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    engineGain = context.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(filter);
    engineOsc2.connect(filter);
    filter.connect(engineGain);
    engineGain.connect(context.destination);
    engineOsc.start();
    engineOsc2.start();
    // The skid: looped noise through a high-pass, gain follows the drift.
    const buffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    skidSource = context.createBufferSource();
    skidSource.buffer = buffer;
    skidSource.loop = true;
    const skidFilter = context.createBiquadFilter();
    skidFilter.type = 'highpass';
    skidFilter.frequency.value = 1200;
    skidGain = context.createGain();
    skidGain.gain.value = 0;
    skidSource.connect(skidFilter);
    skidFilter.connect(skidGain);
    skidGain.connect(context.destination);
    skidSource.start();
    return true;
  }

  /** Start audio after a user gesture (browsers block it before one). */
  function unlock() {
    if (ensure() && context.state === 'suspended') context.resume().catch(() => {});
  }

  function beep(freq, when, duration, volume) {
    if (!context || muted) return;
    const osc = context.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0, when);
    gain.gain.linearRampToValueAtTime(volume, when + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, when + duration);
    osc.connect(gain);
    gain.connect(context.destination);
    osc.start(when);
    osc.stop(when + duration + 0.05);
  }

  /** A countdown beep: low for the red lights, high for green. */
  function countBeep(high) {
    if (!ensure()) return;
    beep(high ? 880 : 440, context.currentTime, high ? 0.5 : 0.18, 0.25);
  }

  /** Short fanfare for the finish: four rising notes. */
  function fanfare() {
    if (!ensure()) return;
    const notes = [523, 659, 784, 1047];
    notes.forEach((freq, i) => {
      beep(freq, context.currentTime + i * 0.13, 0.22, 0.22);
    });
  }

  /** Engine and skid levels for one frame: speed 0..1, drift 0..1. */
  function update(speedRatio, drift, racing) {
    if (!context || muted) return;
    const now = context.currentTime;
    const target = racing ? 0.05 + speedRatio * 0.06 : 0;
    engineGain.gain.setTargetAtTime(target, now, 0.08);
    if (engineOsc) engineOsc.frequency.setTargetAtTime(55 + speedRatio * 165, now, 0.08);
    skidGain.gain.setTargetAtTime(drift > 0.35 ? 0.05 : 0, now, 0.05);
  }

  function setMuted(value) {
    muted = value;
    if (context) {
      if (muted) {
        engineGain.gain.setTargetAtTime(0, context.currentTime, 0.05);
        skidGain.gain.setTargetAtTime(0, context.currentTime, 0.05);
      }
    }
  }

  function isMuted() {
    return muted;
  }

  return { unlock, countBeep, fanfare, update, setMuted, isMuted };
}
