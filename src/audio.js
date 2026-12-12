// Synthetic sounds only. Preferences stay on this device, outside the save.
export function soundscape(weather, nearMamak) {
  const storm = weather === 'tropical_rain';
  const evening = weather === 'golden_evening' || weather === 'night';
  return { storm, evening, clatter: nearMamak, rain: storm ? 0.23 : 0 };
}

export class TamanAudio {
  constructor(button, slider) {
    const key = 'kehidupan_my_volume';
    try { slider.value = localStorage.getItem(key) ?? '45'; } catch { slider.value = '45'; }
    let last = Number(slider.value) || 45;
    const adjust = () => {
      this.volume = slider.valueAsNumber / 100;
      if (this.volume) last = slider.value;
      button.textContent = this.volume ? '🔊' : '🔇';
      button.setAttribute('aria-label', this.volume ? 'Mute' : 'Unmute');
      if (this.master) this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.02);
    };
    adjust();
    const change = () => {
      adjust();
      try { localStorage.setItem(key, slider.value); } catch { /* session only */ }
    };
    slider.oninput = change;
    button.onclick = () => {
      slider.value = this.volume ? 0 : last;
      change();
    };
    const unlock = () => {
      if (!window.AudioContext) return;
      if (!this.ctx) this.start();
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    };
    for (const type of ['pointerdown', 'keydown']) document.addEventListener(type, unlock);
    document.addEventListener('click', e => {
      if (e.target.closest('button')) this.tone(680, 360, 0.045, 0.08);
    }, true);
  }

  start() {
    const ctx = this.ctx = new AudioContext();
    this.master = ctx.createGain();
    this.master.gain.value = this.volume;
    this.master.connect(ctx.destination);
    const noise = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    const source = ctx.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    const layer = frequency => {
      const filter = ctx.createBiquadFilter();
      filter.frequency.value = frequency;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      source.connect(filter).connect(gain).connect(this.master);
      return gain.gain;
    };
    this.rain = layer(3600);
    this.thunder = layer(105);
    this.murmur = layer(480);
    source.start();
    this.next = 0;
  }

  tone(from, to, duration, level, delay = 0, type = 'sine') {
    if (!this.ctx || !this.volume) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + duration);
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(level, t + Math.min(0.025, duration / 5));
    amp.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(amp).connect(this.master);
    osc.start(t);
    osc.stop(t + duration);
  }

  coins() {
    this.tone(1175, 1175, 0.2, 0.12);
    this.tone(1760, 1760, 0.38, 0.11, 0.09);
  }

  meow() {
    this.tone(440, 790, 0.19, 0.12, 0, 'triangle');
    this.tone(790, 370, 0.5, 0.13, 0.12, 'triangle');
  }

  update(weather, nearMamak) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (weather !== this.weather || nearMamak !== this.near) {
      this.weather = weather;
      this.near = nearMamak;
      this.mix = soundscape(weather, nearMamak);
      this.rain.setTargetAtTime(this.mix.rain, t, 0.5);
      this.murmur.setTargetAtTime(nearMamak ? 0.12 : 0, t, 0.5);
      this.next = t + 0.6;
    }
    if (t < this.next || !this.volume) return;
    const { storm, evening, clatter } = this.mix;
    this.next = t + (storm ? 11 : 3) + Math.random() * 4;
    if (storm) {
      this.thunder.setTargetAtTime(1.5, t, 0.18);
      this.thunder.setTargetAtTime(0, t + 0.45, 0.75);
    }
    if (clatter) {
      this.tone(1780, 1670, 0.18, 0.034);
      this.tone(2250, 2150, 0.22, 0.03, 0.13);
    }
    if (evening) {
      const chord = Math.random() < 0.5 ? [196, 247, 294, 370] : [165, 196, 247, 294];
      chord.forEach((f, i) => this.tone(f, f, 3.2, 0.046, i * 0.24));
    }
  }
}
