// Short, layered Web Audio voices. Noise transients, low pitch sweeps and a
// filtered room return share a compressor so rapid bursts stay controlled.
export class AudioBus {
  start() {
    if (!window.AudioContext) return
    if (this.ctx) {
      this.ctx.resume()
      return
    }
    const c = (this.ctx = new AudioContext())
    this.main = c.createGain()
    this.main.gain.value = this.muted ? 0 : 0.57
    this.main.connect(c.createDynamicsCompressor()).connect(c.destination)
    const delay = c.createDelay(),
      level = c.createGain(),
      lp = c.createBiquadFilter()
    delay.delayTime.value = 0.123
    level.gain.value = 0.14
    lp.frequency.value = 1860
    this.echo = delay
    delay.connect(lp).connect(level).connect(this.main)
    level.connect(delay)
    this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate)
    const data = this.noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    const rumble = c.createOscillator(),
      gain = c.createGain()
    rumble.frequency.value = 51
    gain.gain.value = 0.037
    rumble.connect(gain).connect(this.main)
    rumble.start()
  }
  mute() {
    this.muted = !this.muted
    if (this.main) this.main.gain.value = this.muted ? 0 : 0.57
  }
  play(name, point, p) {
    const c = this.ctx
    if (!c || this.muted) return
    const out = c.createStereoPanner()
    let volume = 1
    if (point && p) {
      const x = point.x - p.x,
        z = point.z - p.z,
        r = Math.hypot(x, z)
      out.pan.value = (x * Math.cos(p.face) - z * Math.sin(p.face)) / Math.max(0.1, r)
      volume = Math.min(1, 6 / (2 + r))
    }
    out.connect(this.main)
    out.connect(this.echo)
    const voice = (type, hz, end, amount, length, offset = 0) => {
      const t = c.currentTime + offset,
        g = c.createGain()
      const noise = type === 'noise'
      const source = noise ? c.createBufferSource() : c.createOscillator()
      let f = source
      if (noise) {
        source.buffer = this.noise
        f = c.createBiquadFilter()
        source.connect(f)
      } else source.type = type
      f.frequency.setValueAtTime(hz * (0.96 + 0.08 * Math.random()), t)
      f.frequency.exponentialRampToValueAtTime(end, t + length * 0.78)
      g.gain.setValueAtTime(0.0001, t)
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, amount * volume), t + 0.004)
      g.gain.exponentialRampToValueAtTime(0.0001, t + length)
      f.connect(g).connect(out)
      source.start(t)
      source.stop(t + length + 0.02)
    }
    switch (name) {
      case 'sidearm':
      case 'rifle':
      case 'arc':
        voice('noise', 11000, 840, 0.95, 0.21)
        voice('noise', 1900, 140, 0.98, 0.48)
        voice('sine', name === 'sidearm' ? 239 : 158, 42, 0.94, 0.29)
        voice('noise', 7900, 3600, 0.23, 0.055, 0.073)
        if (name === 'arc') voice('sawtooth', 1260, 57, 0.32, 0.68)
        break
      case 'step':
        voice('noise', 740, 116, 0.22, 0.15)
        voice('sine', 109, 51, 0.112, 0.13)
        break
      case 'boom':
        voice('noise', 3300, 73, 1.37, 0.91)
        voice('sine', 114, 32, 1, 0.74)
        break
      case 'snarl':
      case 'death': {
        const dying = name === 'death'
        for (let i = 0; i < 6; i++) {
          const base = (dying ? 121 : 66) + 15 * Math.sin(i * .92)
          voice('sawtooth', base, dying ? 33 : 97, .11, .26, i * .067)
          voice('noise', 1270, dying ? 111 : 338, .48, .34, i * .067)
        }
        voice('sine', 83, 28, .66, .68)
        voice('noise', 3660, 470, .54, .25, dying ? .44 : .54)
        break
      }
      case 'hiss':
        voice('noise', 3200, 10400, .31, .66)
        voice('triangle', 329, 1420, .13, .52, .13)
        voice('noise', 4300, 234, .44, .31, .71)
        break
      case 'enemy':
        voice('triangle', 760, 128, 0.36, 0.45)
        break
      case 'hit':
        voice('triangle', 1233, 670, 0.18, 0.09)
        voice('noise', 4700, 820, 0.31, 0.12)
        break
      case 'hurt':
        voice('noise', 1309, 77, 0.86, 0.4)
        voice('sawtooth', 116, 44, 0.23, 0.25)
        break
      case 'pickup':
        voice('sine', 570, 696, 0.15, 0.19)
        voice('sine', 920, 1160, 0.15, 0.23, 0.095)
        break
      case 'reload':
      case 'switch':
        voice('noise', 6900, 1430, 0.35, 0.19)
        voice('noise', 4330, 920, 0.29, 0.16, name === 'reload' ? 0.42 : 0.061)
    }
  }
}
