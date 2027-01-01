// Small sounds, made here, no files: a click, a screw, something that slides. Off until somebody turns them on.
export function play(ac, out, name, loud = 1, t = ac.currentTime) {
  const noise = (play.noise ??= (() => { const b = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; })());
  const hiss = (at, len, f0, f1, q, v) => { const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; s.loop = true; f.type = "bandpass"; f.Q.value = q; f.frequency.setValueAtTime(f0, at); f.frequency.exponentialRampToValueAtTime(f1, at + len); g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(v * loud, at + Math.min(0.15, len * 0.2)); g.gain.exponentialRampToValueAtTime(0.0001, at + len); s.connect(f).connect(g).connect(out); s.start(at, Math.random() * 0.5); s.stop(at + len + 0.02); };
  const tone = (at, len, type, f0, f1, v) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, at); o.frequency.exponentialRampToValueAtTime(f1, at + len); g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(v * loud, at + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, at + len); o.connect(g).connect(out); o.start(at); o.stop(at + len + 0.02); };
  if (name === "click") { hiss(t, 0.035, 3200, 1500, 1.4, 0.5); tone(t, 0.07, "triangle", 620, 260, 0.35); }
  if (name === "turn") for (let i = 0; i < 7; i++) hiss(t + i * 0.15, 0.11, 900 + 60 * i, 1500 + 60 * i, 3, 0.1);
  if (name === "slide") hiss(t, 1.4, 500, 1100, 0.9, 0.08);
  if (name === "hiss") hiss(t, 0.8, 5200, 3600, 0.8, 0.07);
  if (name === "light") { tone(t, 0.9, "sine", 98, 110, 0.12); tone(t + 0.05, 0.9, "sine", 392, 440, 0.05); }
}
export function createSound() {
  let ac = null, out = null, on = false;
  return { get on() { return on; }, async turn(yes) { on = yes; if (!yes) return; if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); out = ac.createGain(); out.gain.value = 0.7; out.connect(ac.destination); } await ac.resume(); play(ac, out, "click"); },
    say(name, loud) { if (on && ac) play(ac, out, name, loud); } };
}
