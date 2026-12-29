import { clamp } from './course'

const scale = [523.25, 587.33, 659.25, 739.99, 783.99, 880, 987.77, 1046.5, 1174.66, 1318.5]

export function createAudio() {
  let ctx: AudioContext | undefined
  let muted = false
  let active = false
  let sfxBus: GainNode, loopBus: GainNode
  let osc1: OscillatorNode, osc2: OscillatorNode, grindTone: OscillatorNode
  let engineFilter: BiquadFilterNode, windFilter: BiquadFilterNode
  let engineGain: GainNode, windGain: GainNode, grindGain: GainNode
  let noiseBuf: AudioBuffer

  function ensure() {
    ctx = new AudioContext()
    sfxBus = ctx.createGain()
    sfxBus.gain.value = muted ? 0 : 1
    sfxBus.connect(ctx.destination)

    loopBus = ctx.createGain()
    loopBus.gain.value = 0
    loopBus.connect(ctx.destination)

    // Shared 2-second seamless white/pinkish noise buffer for wind, rail sparks, and crash bursts.
    const len = ctx.sampleRate * 2
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate)
    const data = noiseBuf.getChannelData(0)
    let last = 0
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1
      last = (last + 0.08 * white) / 1.08
      data[i] = last * 2.6 + white * 0.25
    }

    // Dual-oscillator futuristic hover turbine.
    engineFilter = ctx.createBiquadFilter()
    engineFilter.type = 'lowpass'
    engineFilter.frequency.value = 220
    engineFilter.Q.value = 2.2
    engineGain = ctx.createGain()
    engineGain.gain.value = 0.055

    osc1 = ctx.createOscillator()
    osc1.type = 'sawtooth'
    osc1.frequency.value = 68
    osc2 = ctx.createOscillator()
    osc2.type = 'triangle'
    osc2.frequency.value = 102
    const subGain = ctx.createGain()
    subGain.gain.value = 0.65

    osc1.connect(engineFilter)
    osc2.connect(subGain).connect(engineFilter)
    engineFilter.connect(engineGain).connect(loopBus)
    osc1.start()
    osc2.start()

    // High-speed valley wind rush.
    const windSrc = ctx.createBufferSource()
    windSrc.buffer = noiseBuf
    windSrc.loop = true
    windFilter = ctx.createBiquadFilter()
    windFilter.type = 'bandpass'
    windFilter.frequency.value = 520
    windFilter.Q.value = 1.1
    windGain = ctx.createGain()
    windGain.gain.value = 0
    windSrc.connect(windFilter).connect(windGain).connect(loopBus)
    windSrc.start()

    // Metallic rail grind hiss + resonant hum.
    const grindSrc = ctx.createBufferSource()
    grindSrc.buffer = noiseBuf
    grindSrc.loop = true
    const grindFilter = ctx.createBiquadFilter()
    grindFilter.type = 'bandpass'
    grindFilter.frequency.value = 2450
    grindFilter.Q.value = 3.8
    grindGain = ctx.createGain()
    grindGain.gain.value = 0

    grindTone = ctx.createOscillator()
    grindTone.type = 'sawtooth'
    grindTone.frequency.value = 310
    const grindToneGain = ctx.createGain()
    grindToneGain.gain.value = 0.22

    grindSrc.connect(grindFilter).connect(grindGain)
    grindTone.connect(grindToneGain).connect(grindFilter)
    grindGain.connect(loopBus)
    grindSrc.start()
    grindTone.start()
  }

  function levels(paused = false) {
    if (!ctx) return
    const now = ctx.currentTime
    sfxBus.gain.setTargetAtTime(muted || paused ? 0 : 1, now, 0.01)
    loopBus.gain.setTargetAtTime(active && !muted ? 1 : 0, now, 0.025)
  }

  function tone(
    freq: number,
    duration = 0.12,
    end = freq * 1.5,
    type: OscillatorType = 'sine',
    vol = 0.06,
    delay = 0,
  ) {
    if (muted || !ctx) return
    const now = ctx.currentTime + delay
    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, now)
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, end), now + duration)
    g.gain.setValueAtTime(0.0001, now)
    g.gain.linearRampToValueAtTime(vol, now + 0.008)
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration)
    osc.connect(g).connect(sfxBus)
    osc.start(now)
    osc.stop(now + duration + 0.01)
  }

  function noiseBurst(duration: number, cutoff: number, q: number, vol: number, highpass = false) {
    if (muted || !ctx) return
    const now = ctx.currentTime
    const src = ctx.createBufferSource()
    src.buffer = noiseBuf
    src.playbackRate.setValueAtTime(1.1, now)
    src.playbackRate.exponentialRampToValueAtTime(0.45, now + duration)
    const filter = ctx.createBiquadFilter()
    filter.type = highpass ? 'highpass' : 'bandpass'
    filter.frequency.setValueAtTime(cutoff, now)
    filter.frequency.exponentialRampToValueAtTime(Math.max(120, cutoff * 0.35), now + duration)
    filter.Q.value = q
    const g = ctx.createGain()
    g.gain.setValueAtTime(vol, now)
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration)
    src.connect(filter).connect(g).connect(sfxBus)
    src.start(now, Math.random())
    src.stop(now + duration + 0.01)
  }

  return {
    setMode(mode: 'ready' | 'running' | 'paused' | 'finishing' | 'done') {
      active = mode === 'running'
      if (active) {
        if (!ctx) ensure()
        ctx?.resume()
      }
      levels(mode === 'paused')
    },
    toggleMute() {
      muted = !muted
      if (!muted && !ctx) ensure()
      ctx?.resume()
      levels()
      if (!muted) tone(740, 0.1, 1110, 'triangle', 0.055)
      return muted
    },
    update(state: { speed: number; overdrive: number; air: number; grinding: boolean; slope: number }) {
      if (!ctx || muted) return
      const now = ctx.currentTime
      const norm = state.speed
      const baseFreq = 56 + norm * 62 + state.overdrive * 24 + clamp(state.air * 0.9, 0, 12)
      osc1.frequency.setTargetAtTime(baseFreq, now, 0.05)
      osc2.frequency.setTargetAtTime(baseFreq * 1.498, now, 0.05)
      engineFilter.frequency.setTargetAtTime(160 + norm * 310 + state.overdrive * 520, now, 0.06)
      engineGain.gain.setTargetAtTime(0.032 + norm * 0.028 + state.overdrive * 0.02, now, 0.06)

      const airRush = state.grinding ? 0 : clamp(state.air / 3.5, 0, 1)
      const windLevel = clamp((norm - 0.5) * 1.6, 0, 1) * 0.035 + airRush * 0.055 + state.overdrive * 0.025
      windFilter.frequency.setTargetAtTime(420 + norm * 480 + airRush * 650, now, 0.08)
      windGain.gain.setTargetAtTime(windLevel, now, 0.08)

      grindGain.gain.setTargetAtTime(state.grinding ? 0.055 : 0, now, 0.025)
      if (state.grinding) {
        grindTone.frequency.setTargetAtTime(320 + norm * 140 - state.slope * 220, now, 0.04)
      }
    },
    beep() {
      tone(540, 0.14, 540, 'triangle', 0.08)
    },
    start() {
      tone(330, 0.28, 660, 'triangle', 0.055)
      tone(495, 0.34, 990, 'sine', 0.045, 0.05)
      tone(660, 0.38, 1320, 'sine', 0.04, 0.1)
    },
    jump() {
      tone(290, 0.22, 740, 'triangle', 0.062)
      noiseBurst(0.11, 1400, 1.8, 0.025, true)
    },
    land(flight: boolean) {
      tone(flight ? 145 : 105, 0.21, 43, 'triangle', flight ? 0.095 : 0.052)
      noiseBurst(flight ? 0.25 : 0.14, 760, 0.85, flight ? 0.065 : 0.035)
    },
    chargeLaunch() {
      tone(440, 0.18, 1120, 'triangle', 0.055)
      tone(660, 0.18, 1480, 'sine', 0.035, 0.03)
    },
    launch() {
      tone(210, 0.46, 1340, 'sawtooth', 0.042)
      tone(420, 0.42, 1760, 'triangle', 0.048, 0.04)
      noiseBurst(0.26, 1800, 1.2, 0.045, true)
    },
    rail() {
      tone(520, 0.28, 1560, 'triangle', 0.055)
      noiseBurst(0.12, 2600, 3.0, 0.04)
    },
    railHop() {
      tone(640, 0.26, 1280, 'triangle', 0.055)
      tone(960, 0.3, 1920, 'sine', 0.045, 0.045)
      noiseBurst(0.12, 2800, 3.0, 0.04)
    },
    pad() {
      tone(115, 0.46, 860, 'sawtooth', 0.048)
      tone(230, 0.42, 1180, 'triangle', 0.045, 0.03)
      noiseBurst(0.28, 950, 1.1, 0.045)
    },
    gate() {
      const notes = [587.33, 880, 1174.66, 1479.98]
      notes.forEach((n, i) => tone(n, 0.32, n * 1.03, 'triangle', 0.046, i * 0.042))
      noiseBurst(0.22, 1600, 1.4, 0.03, true)
    },
    coin(streak: number) {
      const note = scale[streak % scale.length] * (streak >= 10 ? 1.122 : 1)
      tone(note, 0.13, note * 1.25, 'sine', 0.055)
      tone(note * 2, 0.09, note * 2.5, 'triangle', 0.022, 0.015)
    },
    nearMiss() {
      tone(680, 0.18, 1360, 'sine', 0.042)
      noiseBurst(0.15, 1900, 2.2, 0.035, true)
    },
    hit() {
      tone(165, 0.36, 30, 'sawtooth', 0.075)
      tone(95, 0.32, 24, 'sine', 0.085)
      noiseBurst(0.26, 620, 0.9, 0.085)
    },
    split(ahead: boolean) {
      if (ahead) {
        tone(659.25, 0.11, 659.25, 'triangle', 0.04)
        tone(880, 0.16, 920, 'triangle', 0.045, 0.07)
      } else {
        tone(440, 0.12, 392, 'sine', 0.035)
      }
    },
    finish(record: boolean) {
      const chord = record ? [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98] : [440, 554.37, 659.25, 880]
      chord.forEach((n, i) => tone(n, 0.55, n * 1.015, 'triangle', 0.052, i * 0.065))
    },
  }
}
