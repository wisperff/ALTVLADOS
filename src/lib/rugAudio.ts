'use client';

export interface RugAudio {
  enable(): Promise<boolean>;
  disable(): void;
  hit(position: number, band: number, velocity: number, overdrive: boolean): void;
  sampleLevel(): number;
  dispose(): void;
}

type SafariAudioWindow = Window & { webkitAudioContext?: typeof AudioContext };
type Voice = {
  sources: AudioScheduledSourceNode[];
  nodes: AudioNode[];
  pending: number;
  live: boolean;
  timer?: ReturnType<typeof setTimeout>;
};
type AudioGraph = {
  context: AudioContext;
  clean: GainNode;
  drive: GainNode;
  master: GainNode;
  analyser: AnalyserNode;
  samples: Uint8Array<ArrayBuffer>;
  noise: AudioBuffer;
  nodes: AudioNode[];
};

const MAX_VOICES = 8;
const HIT_INTERVAL = .032;
const OUTPUT_GAIN = .22;
const PENTATONIC = [130.81, 155.56, 174.61, 196, 233.08];
const clamp = (value: number) => Math.max(0, Math.min(1, value));

function curve(amount: number): Float32Array<ArrayBuffer> {
  const values = new Float32Array(512);
  const normal = Math.tanh(amount);
  for (let i = 0; i < values.length; i++) {
    values[i] = Math.tanh((i * 2 / (values.length - 1) - 1) * amount) / normal;
  }
  return values;
}

function makeGraph(context: AudioContext): AudioGraph {
  const clean = context.createGain();
  const drive = context.createGain();
  const soft = context.createWaveShaper();
  const grit = context.createWaveShaper();
  soft.curve = curve(.8);
  grit.curve = curve(2.8);
  grit.oversample = '2x';

  const cleanFilter = context.createBiquadFilter();
  cleanFilter.type = 'lowpass';
  cleanFilter.frequency.value = 6800;
  cleanFilter.Q.value = .5;
  const driveFilter = context.createBiquadFilter();
  driveFilter.type = 'lowpass';
  driveFilter.frequency.value = 4200;
  driveFilter.Q.value = .5;

  const compressor = context.createDynamicsCompressor();
  compressor.threshold.value = -18;
  compressor.knee.value = 12;
  compressor.ratio.value = 8;
  compressor.attack.value = .003;
  compressor.release.value = .12;
  const master = context.createGain();
  master.gain.value = 0;
  const analyser = context.createAnalyser();
  analyser.fftSize = 256;
  analyser.smoothingTimeConstant = .65;
  clean.connect(soft).connect(cleanFilter).connect(compressor);
  drive.connect(grit).connect(driveFilter).connect(compressor);
  compressor.connect(master).connect(analyser).connect(context.destination);

  // One small shared noise buffer; nothing is started or looped on enable.
  const noise = context.createBuffer(1, Math.ceil(context.sampleRate * .5), context.sampleRate);
  const data = noise.getChannelData(0);
  let previous = 0;
  for (let i = 0; i < data.length; i++) {
    const white = Math.random() * 2 - 1;
    data[i] = white * .8 + previous * .2;
    previous = white;
  }
  return {
    context, clean, drive, master, analyser, noise,
    samples: new Uint8Array(analyser.fftSize),
    nodes: [clean, drive, soft, grit, cleanFilter, driveFilter, compressor, master, analyser],
  };
}

/** Inert until an explicit enable gesture. This controller owns no animation loop. */
export function createRugAudio(): RugAudio {
  let graph: AudioGraph | undefined;
  let disposed = false;
  let wanted = false;
  let enabled = false;
  let revision = 0;
  let enabling: Promise<boolean> | undefined;
  let suspending: { context: AudioContext; promise: Promise<void> } | undefined;
  let lastHit = -Infinity;
  let level = 0;
  const voices = new Set<Voice>();

  function release(voice: Voice, stop = false) {
    if (!voice.live) return;
    voice.live = false;
    voices.delete(voice);
    if (voice.timer !== undefined) clearTimeout(voice.timer);
    for (const source of voice.sources) {
      source.onended = null;
      if (stop) {
        try { source.stop(); } catch { /* A voice may already have ended. */ }
      }
    }
    for (const node of voice.nodes) {
      try { node.disconnect(); } catch { /* Cleanup is safe after context closure. */ }
    }
  }

  function silence() {
    enabled = false;
    level = 0;
    lastHit = -Infinity;
    if (graph && graph.context.state !== 'closed') {
      try {
        graph.master.gain.cancelScheduledValues(graph.context.currentTime);
        graph.master.gain.setValueAtTime(0, graph.context.currentTime);
      } catch { /* A failed browser audio device must still release its voices. */ }
    }
    for (const voice of voices) release(voice, true);
  }

  function suspend() {
    if (!graph || graph.context.state === 'closed') return;
    const context = graph.context;
    try {
      const promise = context.suspend().catch(() => {}).finally(() => {
        if (suspending?.promise === promise) suspending = undefined;
      });
      suspending = { context, promise };
    } catch { /* Unsupported device state. */ }
  }

  function settleInactive(context: AudioContext) {
    if (wanted && !disposed) return;
    if (context === graph?.context) silence();
    if (context.state === 'closed') return;
    try {
      if (disposed) void context.close().catch(() => {});
      else if (context === graph?.context) suspend();
      else void context.suspend().catch(() => {});
    } catch { /* A late resume cannot restore the disposed instrument. */ }
  }

  function enable(): Promise<boolean> {
    if (disposed || typeof window === 'undefined') return Promise.resolve(false);
    if (wanted && enabling) return enabling;
    if (wanted && enabled && graph?.context.state === 'running') return Promise.resolve(true);
    const version = ++revision;
    wanted = true;
    let context = graph?.context;
    try {
      if (!context || context.state === 'closed') {
        const Constructor = window.AudioContext || (window as SafariAudioWindow).webkitAudioContext;
        if (!Constructor) {
          wanted = false;
          return Promise.resolve(false);
        }
        silence();
        graph = undefined;
        context = new Constructor();
        graph = makeGraph(context);
      }
      // Called synchronously from the toggle gesture, including Safari's resume.
      const resume = context.resume();
      const current = context;
      const pendingSuspend = suspending?.context === current ? suspending.promise : undefined;
      const settled = pendingSuspend ? Promise.all([resume, pendingSuspend]).then(() => {
        // A resume may resolve before an older, queued suspend takes effect.
        // Finish that queue first, then restore only the newest explicit intent.
        if (!disposed && wanted && version === revision && current.state !== 'running') return current.resume();
      }) : resume;
      const promise = Promise.resolve(settled).then(() => {
        if (disposed || !wanted || version !== revision || current !== graph?.context) {
          settleInactive(current);
          return false;
        }
        if (current.state !== 'running') {
          wanted = false;
          silence();
          suspend();
          return false;
        }
        enabled = true;
        graph.master.gain.cancelScheduledValues(current.currentTime);
        graph.master.gain.setValueAtTime(0, current.currentTime);
        graph.master.gain.linearRampToValueAtTime(OUTPUT_GAIN, current.currentTime + .015);
        return true;
      }).catch(() => {
        if (version === revision) {
          wanted = false;
          silence();
          suspend();
        } else settleInactive(current);
        return false;
      }).finally(() => {
        if (enabling === promise) enabling = undefined;
      });
      enabling = promise;
      return promise;
    } catch {
      wanted = false;
      silence();
      if (!graph && context && context.state !== 'closed') {
        try { void context.close().catch(() => {}); } catch { /* Partially created device. */ }
      } else suspend();
      return Promise.resolve(false);
    }
  }

  function disable() {
    wanted = false;
    revision++;
    enabling = undefined;
    silence();
    suspend();
  }

  function envelope(node: GainNode, peak: number, time: number, duration: number, attack = .003) {
    node.gain.setValueAtTime(0, time);
    node.gain.linearRampToValueAtTime(peak, time + attack);
    node.gain.exponentialRampToValueAtTime(.0001, time + duration);
    node.gain.setValueAtTime(0, time + duration + .008);
  }

  function hit(position: number, band: number, velocity: number, overdrive: boolean) {
    const audio = graph;
    if (!audio || !enabled || !wanted || disposed || audio.context.state !== 'running') return;
    const context = audio.context;
    const now = context.currentTime;
    if (now - lastHit < HIT_INTERVAL || !Number.isFinite(velocity) || velocity <= 0) return;
    lastHit = now;
    const strength = Math.sqrt(clamp(velocity));
    const x = Number.isFinite(position) ? clamp(position) : .5;
    const note = Number.isFinite(band) ? ((Math.floor(band) % PENTATONIC.length) + PENTATONIC.length) % PENTATONIC.length : 0;
    const time = now + .002;
    const destination = overdrive ? audio.drive : audio.clean;
    while (voices.size >= MAX_VOICES) release(voices.values().next().value!, true);
    const voice: Voice = { sources: [], nodes: [], pending: 0, live: true };
    voices.add(voice);

    function gain(peak: number, duration: number, attack?: number) {
      const node = context.createGain();
      voice.nodes.push(node);
      envelope(node, peak * strength, time, duration, attack);
      node.connect(destination);
      return node;
    }

    function play(source: AudioScheduledSourceNode, duration: number) {
      voice.sources.push(source);
      voice.pending++;
      source.onended = () => {
        voice.pending--;
        if (voice.pending <= 0) release(voice);
      };
      source.start(time);
      source.stop(time + duration + .01);
    }

    try {
      if (x < .34) {
        const kick = context.createOscillator();
        voice.nodes.push(kick);
        kick.type = 'sine';
        kick.frequency.setValueAtTime(145 + note * 9, time);
        kick.frequency.exponentialRampToValueAtTime(43 + note * 2, time + .085);
        kick.connect(gain(.5, .27));
        play(kick, .28);
      } else {
        const noise = context.createBufferSource();
        voice.nodes.push(noise);
        noise.buffer = audio.noise;
        const filter = context.createBiquadFilter();
        voice.nodes.push(filter);
        filter.type = x < .72 ? 'bandpass' : 'highpass';
        filter.frequency.value = x < .72 ? 1850 : 4600;
        filter.Q.value = x < .72 ? .7 : .5;
        const duration = x < .72 ? .15 : (x > .91 || note === 4 ? .12 : .065);
        noise.connect(filter).connect(gain(x < .72 ? .23 : .13, duration));
        play(noise, duration + .01);

        if (x < .72) {
          const riff = context.createOscillator();
          voice.nodes.push(riff);
          riff.type = 'sawtooth';
          riff.frequency.setValueAtTime(PENTATONIC[note], time);
          riff.frequency.exponentialRampToValueAtTime(PENTATONIC[note] * .997, time + .2);
          const tone = context.createBiquadFilter();
          voice.nodes.push(tone);
          tone.type = 'lowpass';
          tone.frequency.value = 1100 + note * 170;
          tone.Q.value = .6;
          riff.connect(tone).connect(gain(.1, .22, .006));
          play(riff, .23);
        }
      }
      // onended handles normal cleanup; the bounded timer also covers device loss.
      voice.timer = setTimeout(() => release(voice, true), 360);
    } catch {
      release(voice, true);
    }
  }

  function sampleLevel() {
    if (!enabled || !wanted || !graph || graph.context.state !== 'running') return 0;
    try {
      graph.analyser.getByteTimeDomainData(graph.samples);
      let sum = 0;
      for (const value of graph.samples) {
        const normalized = (value - 128) / 128;
        sum += normalized * normalized;
      }
      level = Math.max(Math.sqrt(sum / graph.samples.length) * 8, level * .7);
      return clamp(level);
    } catch {
      return 0;
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    disable();
    const previous = graph;
    graph = undefined;
    if (!previous) return;
    for (const node of previous.nodes) {
      try { node.disconnect(); } catch { /* Context may already be closed. */ }
    }
    if (previous.context.state !== 'closed') {
      try { void previous.context.close().catch(() => {}); } catch { /* Idempotent teardown. */ }
    }
  }

  return { enable, disable, hit, sampleLevel, dispose };
}
