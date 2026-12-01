// Procedural sound: every effect is a few WebAudio oscillators, no audio files.
// The context starts on the first user gesture; every call before that is a no-op,
// and a browser without WebAudio simply stays silent.
export function createAudio() {
  let ctx = null;
  let enabled = true;

  function context() {
    if (ctx) return ctx;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      ctx = new AudioContext();
    } catch {
      return null;
    }
    return ctx;
  }

  function tone(freq, duration, type, volume, slideTo) {
    if (!enabled) return;
    const ac = context();
    if (!ac || ac.state === 'suspended') {
      if (ac) ac.resume().catch(() => {});
      return;
    }
    try {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ac.currentTime);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), ac.currentTime + duration);
      gain.gain.setValueAtTime(volume, ac.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + duration);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start();
      osc.stop(ac.currentTime + duration + 0.02);
    } catch {
      enabled = false;
    }
  }

  return {
    unlock() {
      context();
    },
    chop() {
      tone(180, 0.09, 'square', 0.08, 90);
    },
    pickup() {
      tone(660, 0.08, 'sine', 0.1, 990);
    },
    craft() {
      tone(440, 0.1, 'triangle', 0.12);
      setTimeout(() => tone(660, 0.14, 'triangle', 0.12), 90);
    },
    denied() {
      tone(140, 0.16, 'sawtooth', 0.08, 90);
    },
    hurt() {
      tone(220, 0.22, 'sawtooth', 0.14, 70);
    },
    wolf() {
      tone(90, 0.5, 'sawtooth', 0.1, 55);
    },
    eat() {
      tone(520, 0.07, 'sine', 0.09, 700);
    },
    dawn() {
      tone(523, 0.18, 'triangle', 0.1);
      setTimeout(() => tone(659, 0.18, 'triangle', 0.1), 140);
      setTimeout(() => tone(784, 0.3, 'triangle', 0.1), 280);
    },
    night() {
      tone(330, 0.3, 'triangle', 0.09, 165);
    },
  };
}
