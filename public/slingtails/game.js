;(() => {
  'use strict'
  const { Engine, Bodies, Body, Composite, Events } = Matter
  const $ = (s) => document.querySelector(s),
    cv = $('#field'),
    c = cv.getContext('2d'),
    bar = $('#bar'),
    cover = $('#cover'),
    panel = $('.panel')
  const icons = {
    pause: 'M8 5h5v22H8zM19 5h5v22h-5z',
    reset: 'M9 9A11 11 0 1 1 6 20L11 19A6 6 0 1 0 13 11L17 15H4V3Z',
    sound:
      'M3 12H9L16 5V27L9 20H3Z M20 12Q24 16 20 20L22 22Q28 16 22 10Z M25 7Q34 16 25 25L27 27Q38 16 27 5Z',
    mute: 'M2 12H8L15 5V27L8 20H2Z M20 10L24 14L28 10L31 13L27 17L31 21L28 24L24 20L20 24L17 21L21 17L17 13Z',
    grid: 'M2 2H14V14H2ZM18 2H30V14H18ZM2 18H14V30H2ZM18 18H30V30H18Z',
    play: 'M8 4L28 16L8 28Z',
  }
  function icon(i) {
    return (
      '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="' +
      icons[i] +
      '" fill="#fffef2" stroke="' +
      (i === 'grid' ? '#0c2d50' : '#853a0b') +
      '" stroke-width="3.4" stroke-linejoin="round" paint-order="stroke"/></svg>'
    )
  }
  const star =
    '<svg viewBox="0 0 50 50" aria-hidden="true"><path d="M25 3 Q27 3 32 16L47 19Q49 20 37 32L39 46Q38 48 25 41L11 47Q9 47 13 32L3 21Q2 18 18 16Z" stroke="#81360c" stroke-linejoin="round" stroke-width="3" fill="#ffad00"/><path fill="#ffe528" d="M25 5L31 18L46 20L34 29L36 42L25 36L14 42L16 29L5 20L19 18Z"/><path fill="#fff7ad" d="M25 5L22 21L7 20L19 18Z"/></svg>'
  const url = {
    bay: 'bay.webp',
    cliff: 'cliff.webp',
    fox: 'fox.webp',
    ice: 'ice.webp',
    bolt: 'bolt.webp',
    bat: 'bat.webp',
  }
  const img = {},
    PI = Math.PI,
    TAU = 2 * PI,
    { sin, cos, abs, min, max, hypot, round, random } = Math,
    clamp = (n, l, h) => min(h, max(l, n))
  let tall,
    W,
    H,
    s,
    ox,
    oy,
    dpr,
    t = 0,
    prev = 0,
    acc = 0
  const X = 282,
    Y = 459,
    G = 615,
    R = 33,
    B = 29,
    gravity = 1560,
    step = 1000 / 120,
    stretch = 138,
    force = 10.7
  const powers = { fox: 'Blast', ice: 'Split', bolt: 'Dash' },
    colors = { fox: '#ff9521', ice: '#50eaff', bolt: '#ffda23' }
  let save = {}
  try {
    save = JSON.parse(localStorage.getItem('slingtails.v1')) || {}
  } catch {}
  save.best = save.best || {}
  const persist = () => {
    try {
      localStorage.setItem('slingtails.v1', JSON.stringify(save))
    } catch {}
  }
  let ac,
    bus,
    beat = 0,
    beatAt = 0,
    nextBird = 2,
    lastBreak = {}
  function unlock() {
    if (save.mute) return
    try {
      if (!ac) {
        ac = new (window.AudioContext || window.webkitAudioContext)()
        bus = ac.createGain()
        bus.gain.value = 0.54
        const limiter = ac.createDynamicsCompressor()
        limiter.threshold.value = -13
        limiter.knee.value = 8
        limiter.ratio.value = 7
        limiter.attack.value = 0.004
        limiter.release.value = 0.16
        bus.connect(limiter)
        limiter.connect(ac.destination)
      }
      if (ac.state === 'suspended') ac.resume()
    } catch {}
  }
  function tone(a, b, len, volume = 0.2, type = 'sine', delay = 0) {
    if (!ac || !bus || save.mute) return
    let n = ac.currentTime + delay,
      o = ac.createOscillator(),
      v = ac.createGain()
    o.type = type
    o.frequency.setValueAtTime(a, n)
    o.frequency.exponentialRampToValueAtTime(b, n + len)
    v.gain.setValueAtTime(0.001, n)
    v.gain.linearRampToValueAtTime(volume, n + 0.008)
    v.gain.exponentialRampToValueAtTime(0.0001, n + len)
    o.connect(v)
    v.connect(bus)
    o.start(n)
    o.stop(n + len + 0.01)
  }
  function noise(len, freq, vol) {
    if (!ac || !bus || save.mute) return
    const buffer = ac.createBuffer(1, round(ac.sampleRate * len), ac.sampleRate),
      d = buffer.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = (random() * 2 - 1) * (1 - i / d.length) ** 3
    let src = ac.createBufferSource(),
      filter = ac.createBiquadFilter(),
      v = ac.createGain()
    src.buffer = buffer
    filter.frequency.value = freq
    v.gain.value = vol
    src.connect(filter)
    filter.connect(v)
    v.connect(bus)
    src.start()
  }
  function music(notes) {
    notes.forEach((n, i) => {
      tone(n, n * 1.01, 0.42, 0.24, 'triangle', i * 0.105)
      tone(n * 2, n * 2, 0.23, 0.07, 'sine', i * 0.105)
    })
  }

  // Each syllable uses a pitch curve, a resonant filter and a quiet overtone.
  function voice(notes, duration, delay = 0, gain = 0.15, vowel = 1540) {
    if (!ac || save.mute) return
    const now = ac.currentTime + delay,
      ratio = 0.96 + random() * 0.08,
      env = ac.createGain(),
      mouth = ac.createBiquadFilter()
    mouth.type = 'lowpass'
    mouth.frequency.setValueAtTime(vowel * 0.76, now)
    mouth.frequency.linearRampToValueAtTime(vowel * 1.28, now + duration * 0.44)
    mouth.frequency.exponentialRampToValueAtTime(vowel * 0.57, now + duration)
    mouth.Q.value = 4
    mouth.connect(env)
    env.connect(bus)
    env.gain.setValueAtTime(0.0001, now)
    env.gain.linearRampToValueAtTime(gain, now + 0.018)
    env.gain.linearRampToValueAtTime(gain * 0.8, now + duration * 0.64)
    env.gain.exponentialRampToValueAtTime(0.0001, now + duration)
    for (let h of [1, 2]) {
      const o = ac.createOscillator(),
        g = ac.createGain()
      o.type = h === 1 ? 'triangle' : 'sine'
      g.gain.value = h === 1 ? 1 : 0.22
      notes.forEach((n, i) =>
        o.frequency[i ? 'exponentialRampToValueAtTime' : 'setValueAtTime'](
          n * h * ratio,
          now + (duration * i) / (notes.length - 1),
        ),
      )
      o.connect(g)
      g.connect(mouth)
      o.start(now)
      o.stop(now + duration + 0.01)
    }
  }
  function callOut(type) {
    if (type === 'fox') {
      voice([320, 570, 660, 565], 0.135, 0.035, 0.19)
      voice([490, 800, 875, 790, 810, 610, 380], 0.49, 0.16, 0.18, 1860)
    } else if (type === 'ice') {
      for (let i = 0; i < 3; i++)
        voice([520 + i * 96, 805 + i * 100, 655 + i * 110], 0.148, i * 0.115 + 0.05, 0.15, 2310)
    } else voice([265, 355, 670, 730, 695, 535, 355, 260], 0.48, 0.04, 0.19, 1330)
  }
  function twang() {
    noise(0.11, 5200, 0.26)
    noise(0.48, 940, 0.33)
    tone(410, 79, 0.23, 0.33, 'triangle')
    tone(601, 101, 0.22, 0.13, 'sine', 0.034)
    tone(175, 80, 0.21, 0.18, 'triangle', 0.07)
  }
  function fracture(k) {
    if (t - lastBreak[k] < 0.042) return
    lastBreak[k] = t
    if (k === 'i') {
      noise(0.28, 5600, 0.19)
      for (let i = 0; i < 7; i++) {
        const f = 1400 + random() * 1950
        tone(f, f * 0.96, 0.09 + random() * 0.22, 0.077, 'sine', i * 0.021)
      }
    } else if (k === 's') {
      noise(0.42, 530, 0.86)
      tone(128, 41, 0.39, 0.4, 'triangle')
      for (let i = 0; i < 4; i++) tone(236 + random() * 82, 100, 0.08, 0.14, 'triangle', 0.062 * i)
    } else {
      noise(0.18, 2300, 0.32)
      tone(235, 86, 0.154, 0.26, 'triangle')
      for (let i = 0; i < 4; i++)
        tone(420 + random() * 250, 180 + random() * 100, 0.057, 0.13, 'triangle', random() * 0.145)
    }
  }
  function popBat(chain) {
    const f = min(1.5, 0.95 + chain * 0.09)
    voice([400 * f, 610 * f, 365 * f, 123 * f], 0.245, 0, 0.18, 1260)
    tone(310 * f, 81, 0.135, 0.29)
    tone(560 * f, 1100 * f, 0.14, 0.14, 'sine', 0.073)
  }
  function islandSong() {
    if (!ac || save.mute || document.hidden || screen || ac.state !== 'running') return
    const now = ac.currentTime
    if (now >= nextBird && phase === 'ready') {
      nextBird = now + 7 + random() * 9
      const root = 1580 + random() * 460
      tone(root, root * 1.28, 0.109, 0.023)
      tone(root * 1.22, root * 0.95, 0.19, 0.022, 'sine', 0.14)
      noise(1.6, 600, 0.043)
    }
    if (save.musicOff || now < beatAt) return
    beatAt = now + 0.18
    const b = beat++ % 64,
      j = b % 16,
      root = [261.63, 196, 220, 174.61][b >> 4]
    const vol = phase === 'flying' ? 0.36 : 1
    if (j === 0 || j === 6 || j === 10) {
      const f = j === 6 ? root * 0.75 : root * 0.5
      tone(f * 1.013, f, 0.47, 0.106 * vol, 'sine')
      tone(f * 2.02, f * 2, 0.26, 0.043 * vol, 'triangle')
    }
    if ([2, 5, 8, 12, 14].includes(j)) noise(0.076, 4700, 0.022 * vol)
    const tune = [
      76, 0, 79, 0, 0, 72, 76, 0, 79, 0, 81, 79, 0, 0, 0, 0, 74, 0, 71, 0, 0, 74, 0, 0, 79, 0, 0, 0, 0, 0, 0,
      0, 72, 0, 76, 0, 0, 81, 79, 0, 76, 0, 72, 0, 0, 0, 69, 0, 72, 0, 0, 0, 69, 0, 65, 0, 0, 0, 69, 0, 72, 0,
      74, 0,
    ]
    const variation = Math.floor((beat - 1) / 64) % 4
    const bridge = [
      72, 0, 0, 0, 67, 0, 72, 0, 0, 0, 76, 0, 79, 0, 76, 0, 74, 0, 0, 0, 0, 0, 71, 0, 0, 0, 67, 0, 0, 0, 0, 0,
      69, 0, 72, 0, 76, 0, 0, 0, 72, 0, 0, 69, 0, 0, 0, 0, 65, 0, 69, 0, 72, 0, 0, 0, 0, 0, 0, 0, 67, 0, 0, 0,
    ]
    const note =
      variation === 1 ? bridge[b] : variation === 3 ? 0 : variation === 2 && j < 8 ? bridge[b] : tune[b]
    if (note) {
      const f = 440 * 2 ** ((note - 69) / 12)
      tone(f * 1.006, f, 0.425, 0.046 * vol, 'sine')
      tone(f * 2.99, f * 2.988, 0.13, 0.013 * vol)
    }
  }
  function celebrate(count) {
    for (let i = 0; i < count; i++) {
      const root = [523.25, 659.25, 783.99][i]
      tone(root, root, 0.52, 0.26, 'triangle', i * 0.205)
      tone(root * 2, root * 2, 0.37, 0.14, 'sine', i * 0.205 + 0.036)
    }
    const offset = count * 0.205
    ;[523, 659, 784, 1046].forEach((f, i) => tone(f, f, 1, 0.12, 'triangle', offset + i * 0.047))
    voice([390, 680, 710, 525], 0.41, offset + 0.1, 0.12)
  }
  function click() {
    tone(510, 830, 0.13)
  }
  function soundButton() {
    $('#sound').innerHTML = icon(save.mute ? 'mute' : 'sound')
    $('#sound').setAttribute('aria-label', save.mute ? 'Turn sound on' : 'Mute sound')
  }
  $('#pause').innerHTML = icon('pause')
  $('#reset').innerHTML = icon('reset')
  soundButton()
  $('#sound').onclick = () => {
    save.mute = !save.mute
    if (bus) bus.gain.value = save.mute ? 0 : 0.54
    unlock()
    click()
    soundButton()
    persist()
  }
  $('#score').innerHTML = star + '<span>0</span>'
  const levels = [
    [
      'fox ice bolt',
      [
        [1130, 258, 'wi', 1, 1],
        [942, 0, 'c'],
        [1318, 0, 'c'],
      ],
    ],
    [
      'ice fox bolt',
      [
        [1020, 166, 'i', 1, 1],
        [1240, 166, 'wi', 1, 1],
      ],
    ],
    [
      'bolt fox ice',
      [
        [957, 116, 'w', 0, 1],
        [1140, 194, 'iw', 1, 1],
        [1320, 116, 'i', 1, 0],
      ],
    ],
    [
      'fox bolt ice',
      [
        [1120, 252, 'isw', 1, 1],
        [934, 0, 't'],
        [1310, 0, 'c'],
      ],
    ],
    [
      'ice bolt fox',
      [
        [975, 140, 'i', 1, 1],
        [1140, 140, 'w', 1, 0],
        [1305, 140, 'i', 1, 1],
      ],
    ],
    [
      'bolt ice fox',
      [
        [1015, 194, 'ww', 1, 1],
        [1142, 0, 't'],
        [1285, 172, 'si', 1, 1],
      ],
    ],
    [
      'fox ice bolt',
      [
        [978, 144, 'si', 1, 0],
        [1154, 184, 'iiw', 1, 1],
        [1320, 124, 'w', 1, 1],
      ],
    ],
    [
      'ice fox bolt',
      [
        [1026, 210, 'wiw', 1, 1],
        [1262, 208, 'isi', 1, 1],
      ],
    ],
    [
      'bolt bolt fox',
      [
        [955, 122, 'ww', 1, 1],
        [1134, 180, 'swi', 1, 0],
        [1308, 138, 'ww', 1, 1],
      ],
    ],
    [
      'fox ice bolt',
      [
        [1030, 202, 'ss', 1, 1],
        [1152, 0, 't'],
        [1280, 180, 'iwi', 1, 1],
      ],
    ],
    [
      'ice bolt fox',
      [
        [976, 152, 'iii', 1, 1],
        [1150, 163, 'ww', 1, 1],
        [1316, 140, 'is', 1, 1],
      ],
    ],
    [
      'fox bolt ice',
      [
        [966, 148, 'sw', 1, 1],
        [1140, 186, 'wis', 1, 1],
        [1315, 142, 'si', 1, 1],
      ],
    ],
  ]
  let engine,
    world,
    lv,
    queue,
    active,
    shot,
    phase,
    aim,
    origin,
    pid,
    trail,
    oldTrail,
    coins,
    particles,
    targets,
    score,
    shotTime,
    quiet,
    endWait,
    shake,
    first,
    screen = '',
    noticeUntil = 0,
    creak = 0
  let pick = -1,
    chain = 0,
    bestChain = 0,
    bonus = 0,
    comet = null,
    slow = 0,
    zoom = 0,
    loadedAt = 0,
    events = [],
    cheerAt = 0,
    flyBy = 0
  const reduced = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  function rating() {
    return (
      1 + (queue.length > 0 || coins.length <= 1) + (queue.length >= 2 || (!coins.length && queue.length > 0))
    )
  }
  function shout(msg, color = '#fff16b', life = 0.88) {
    events = [{ msg, color, start: t, life }]
  }
  function slot(i) {
    return lv >= 6 ? 195 - i * 76 : 171 - i * 85
  }
  function swap(i, cycle = false) {
    if (phase !== 'ready' || !queue[i] || !i) return
    if (cycle) queue.push(queue.shift())
    else [queue[0], queue[i]] = [queue[i], queue[0]]
    loadedAt = t
    burst(X, Y, '#fff3a4', 10, 128)
    tone(356, 860, 0.16, 0.19, 'triangle')
    shout(powers[queue[0]] + ' ready!', colors[queue[0]], 0.75)
  }
  function startComet(coin) {
    comet = { born: t, x: coin.x, y: coin.y, origin: coin }
    shout('Star strike!', '#ffe249')
    music([659, 988, 1319])
    tone(1110, 220, 0.56, 0.18, 'triangle')
  }
  function updateComet() {
    if (!comet) return
    let target = all()
      .filter((o) => o.kind === 'bat')
      .sort((a, b) => b.position.x - a.position.x)[0]
    let d = clamp((t - comet.born) / 0.52, 0, 1)
    const from = comet.origin
    comet.x = from.x + ((target?.position.x ?? 1130) - from.x) * d * d
    comet.y = from.y + ((target?.position.y ?? G) - from.y) * d + 64 * sin(d * PI)
    if (d >= 1) {
      const { x, y } = comet
      comet = null
      if (target) remove(target)
      else points(500, x, y)
      burst(x, y, '#ffc405', 30, 332)
      ring(x, y, '#fffb89', 120)
      shake = 8
      noise(0.27, 1000, 0.5)
      tone(296, 81, 0.24, 0.38, 'triangle')
    }
  }
  const all = () => world.bodies
  function add(o, k, props = {}) {
    Object.assign(o, { kind: k, ...props })
    Composite.add(world, o)
    return o
  }
  function block(x, y, w, h, k) {
    let dens = { i: 0.00074, w: 0.001, s: 0.00175, t: 0.00085, c: 0.00086 }[k]
    return add(
      Bodies.rectangle(x, y, w, h, {
        density: dens,
        friction: 0.78,
        restitution: 0.035,
        chamfer: { radius: 2 },
      }),
      k,
      { w, h, hp: { w: 10, i: 5, s: 22, t: 4, c: 9 }[k], damage: 0 },
    )
  }
  function bat(x, y) {
    targets++
    return add(
      Bodies.circle(x, y - B, B, {
        density: 0.00075,
        friction: 0.8,
        frictionStatic: 2,
        frictionAir: 0.015,
        restitution: 0.15,
      }),
      'bat',
      { r: B, hp: 4.6, damage: 0 },
    )
  }
  function tower([x, w, materials, inside, top]) {
    let y = G
    if (!w) {
      block(x, y - 35, 70, 70, materials)
      return
    }
    for (let i = 0; i < materials.length; i++) {
      let k = materials[i],
        h = materials.length === 3 ? 87 : 106,
        d = k === 's' ? 34 : 30
      for (let sign of [-1, 1]) block(x + sign * (w / 2 - d / 2 - 9), y - h / 2, d, h, k)
      if (inside && (i === 0 || lv === 0 || (materials.length === 3 && i === 1 && w > 155))) bat(x, y)
      y -= h
      block(x, y - 14, w, 28, k === 's' ? 's' : 'w')
      y -= 28
      w = max(108, w - (w > 200 ? 82 : 26))
    }
    if (top) bat(x, y)
  }
  function closePanel() {
    cover.hidden = true
    screen = ''
    bar.inert = false
    prev = performance.now()
  }
  function start(n) {
    lv = n
    closePanel()
    pick = -1
    chain = bestChain = bonus = slow = zoom = flyBy = 0
    loadedAt = t - 1
    events = []
    comet = null
    cheerAt = t + 5
    engine = Engine.create({ positionIterations: 10, velocityIterations: 8, enableSleeping: false })
    world = engine.world
    engine.gravity.y = gravity / 1000
    for (const [x, width] of [
      [-300, 1430],
      [1650, 1560],
    ])
      add(Bodies.rectangle(x, G + 750, width, 1500, { isStatic: true, friction: 0.95 }), 'land')
    queue = levels[n][0].split(' ')
    if (n >= 6) queue.push('fox')
    targets = score = shake = shotTime = quiet = endWait = 0
    for (const spec of levels[n][1]) tower(spec)
    for (let i = 0; i < 90; i++) Engine.update(engine, step)
    Events.on(engine, 'collisionStart', hit)
    particles = []
    trail = []
    oldTrail = []
    coins = [0, 1, 2].map((v) => ({
      x: 510 + v * 133,
      y: 299 - v * 48 + v * v * 15 + sin(n * 3 + v) * min(n * 6, 42),
    }))
    first = true
    active = null
    shot = null
    phase = 'ready'
    aim = null
    pid = null
    noticeUntil = 0
    acc = 0
    $('#level').innerHTML = icon('grid') + '<span>LEVEL ' + (lv + 1) + '</span>'
    points(0)
    toast('')
  }
  function points(n, x, y) {
    score += n
    $('#score span').textContent = score.toLocaleString('en-US')
    if (x !== undefined && n >= 300) {
      const life = n === 300 ? 0.52 : 0.83
      particles.push({
        x,
        y: y - (n === 300 ? 28 : 0),
        vy: -74,
        vx: 0,
        l: life,
        max: life,
        small: n === 300,
        text: '+' + n,
      })
    }
  }
  function toast(str, duration = 999) {
    $('#toast').hidden = !str
    $('.bubble').textContent = str
    noticeUntil = t + duration
  }
  function modal(name, title, body, buttons) {
    screen = name
    cancel()
    bar.inert = true
    cover.hidden = false
    panel.innerHTML =
      '<h1 id="heading">' +
      title +
      '</h1>' +
      body +
      buttons.map(([title, fn]) => '<button class="big">' + title + '</button>').join('')
    panel.querySelectorAll('.big').forEach(
      (el, i) =>
        (el.onclick = () => {
          unlock()
          click()
          buttons[i][1]()
        }),
    )
    panel.scrollTop = 0
    panel.querySelector('.big').focus({ preventScroll: true })
  }
  function pause() {
    if (screen) return
    modal(
      'pause',
      'Slingtails',
      '<p>Tap a waiting kitten to swap. Drag back and release. Tap in flight to use its power.</p><div class="powers">' +
        Object.keys(powers)
          .map((k) => '<div><img src="' + url[k] + '" alt="">' + powers[k] + '</div>')
          .join('') +
        '</div><p class="tip">Collect 3 coins to call down a Star Strike. Hit several bats in one shot for a combo.</p><p class="keys">Arrows aim · Space fires or uses power · Q swaps</p>',
      [['Resume', closePanel]],
    )
    actions(false)
    const track = document.createElement('button')
    const render = () => {
      track.textContent = save.musicOff ? 'Music off' : 'Music on'
      track.setAttribute('aria-pressed', String(!save.musicOff))
    }
    track.className = 'track'
    render()
    track.onclick = () => {
      save.musicOff = !save.musicOff
      render()
      unlock()
      click()
      persist()
    }
    panel.querySelector('.actions').append(track)
  }
  function actions(retry = true) {
    let row = document.createElement('div')
    row.className = 'actions'
    panel.append(row)
    for (const [i, label, fn] of [
      ['grid', 'Choose level', choose],
      ['reset', 'Retry', () => start(lv)],
      ...(retry ? [] : [['sound', 'Toggle sound', () => $('#sound').click()]]),
    ]) {
      const el = document.createElement('button')
      el.setAttribute('aria-label', label)
      el.innerHTML = icon(i === 'sound' && save.mute ? 'mute' : i)
      row.append(el)
      el.onclick = () => {
        unlock()
        fn()
        if (i === 'sound') el.innerHTML = icon(save.mute ? 'mute' : i)
      }
    }
  }
  function choose() {
    const back = screen
    modal(
      'levels',
      'Choose level',
      '<p class="chain">★ ' +
        levels.reduce((count, _, i) => count + (save.best[i]?.stars || 0), 0) +
        ' / ' +
        levels.length * 3 +
        ' stars</p><div id="tiles"></div>',
      [
        [
          'Back',
          () => {
            if (back === 'pause') {
              closePanel()
              pause()
            } else if (back === 'result') results()
            else closePanel()
          },
        ],
      ],
    )
    levels.forEach((l, i) => {
      let el = document.createElement('button'),
        b = save.best[i]
      el.className = 'tile'
      el.disabled = i > 0 && !save.best[i - 1]
      el.innerHTML =
        '<b>' +
        (i + 1) +
        '</b><small>' +
        (b ? '★'.repeat(b.stars) : el.disabled ? 'LOCKED' : 'PLAY') +
        '</small>'
      el.onclick = () => {
        click()
        start(i)
      }
      $('#tiles').append(el)
    })
  }
  function results() {
    let won = !targets,
      final = won && lv === levels.length - 1,
      stars = rating()
    modal(
      'result',
      won ? (final ? 'Islands cleared!' : 'Level clear!') : 'Try again',
      won
        ? '<div class="rating">' +
            [1, 2, 3].map((i) => (i > stars ? star.replace('<svg', '<svg class="off"') : star)).join('') +
            '</div><p class="scoreText">' +
            score.toLocaleString('en-US') +
            ' points</p>' +
            (bestChain > 1
              ? '<p class="chain">' +
                bestChain +
                ' bats in one shot · +' +
                bonus.toLocaleString('en-US') +
                ' combo points</p>'
              : '') +
            '<p>Best ' +
            save.best[lv].score.toLocaleString('en-US') +
            '</p>'
        : '<p>' +
            targets +
            ' bat' +
            (targets === 1 ? ' is' : 's are') +
            ' still standing. Try a different angle.</p>',
      [
        [
          won ? (final ? 'Play again' : 'Next level') : 'Retry',
          () => start(won ? (lv + 1) % levels.length : lv),
        ],
      ],
    )
    if (won) actions()
    else {
      const b = document.createElement('button')
      b.className = 'big'
      b.innerText = 'Levels'
      b.onclick = choose
      panel.append(b)
    }
  }
  function finish() {
    if (!targets) {
      points(queue.length * 1000)
      const old = save.best[lv] || {}
      save.best[lv] = { score: max(score, old.score || 0), stars: max(old.stars || 0, rating()) }
      persist()
      celebrate(rating())
    } else {
      music([392, 330, 261, 196])
      voice([390, 455, 270, 176], 0.35, 0.38, 0.14, 912)
    }
    toast('')
    results()
  }
  // Keep focus off clicked buttons so Space still aims and launches.
  bar.onmousedown = (e) => e.preventDefault()
  $('#level').onclick = () => {
    unlock()
    click()
    choose()
  }
  $('#pause').onclick = () => {
    unlock()
    click()
    pause()
  }
  $('#reset').onclick = () => {
    unlock()
    click()
    start(lv)
  }

  function burst(x, y, color, count = 16, speed = 280) {
    for (let i = 0; i < count; i++) {
      let a = random() * TAU,
        v = (0.2 + random()) * speed,
        l = 0.35 + random() * 0.4
      particles.push({
        x,
        y,
        vx: cos(a) * v,
        vy: sin(a) * v - 110,
        l,
        max: l,
        color: i % 4 ? color : '#fff6ba',
        r: 3 + random() * 8,
        spin: random() * 12,
      })
    }
  }
  function ring(x, y, color, r) {
    particles.push({ x, y, vx: 0, vy: 0, l: 0.36, max: 0.36, ring: r, color })
  }
  function remove(o) {
    if (o.gone) return
    o.gone = true
    Composite.remove(world, o)
    if (o.kind === 'cat') {
      if (o === active) active = null
      return
    }
    const { x, y } = o.position,
      k = o.kind
    if (k === 'bat') {
      targets--
      chain++
      bestChain = max(bestChain, chain)
      const extra = min(1000, 250 * (chain - 1))
      bonus += extra
      points(1000 + extra, x, y - 35)
      popBat(chain)
      if (chain >= 2) shout(chain + '× COMBO!', '#ffdb28', 1.03)
      if (!targets) {
        slow = 0.27
        for (let j of [955, 1250]) burst(j, 380, '#ffda30', 26, 456)
      }
      burst(x, y, '#da64ff', 25)
      ring(x, y, '#ffe4fa', 82)
    } else {
      points(k === 's' ? 250 : 100)
      burst(x, y, { w: '#e9953c', i: '#55e2ff', s: '#a4c8ce', c: '#df8843', t: '#ff5b16' }[k], 12)
      fracture(k)
      if (k === 't') explode(x, y, 173)
    }
  }
  function hurt(o, d) {
    if (o.hp && !o.gone) {
      o.damage += d
      if (o.damage >= o.hp) remove(o)
    }
  }
  function explode(x, y, r) {
    shake = 11
    ring(x, y, '#ffdf51', r)
    burst(x, y, '#ff5922', 38, 440)
    noise(0.63, 820, 1)
    noise(0.14, 5300, 0.42)
    tone(138, 29, 0.48, 0.54, 'triangle')
    tone(79, 38, 0.58, 0.35, 'sine', 0.062)
    for (const o of all().slice()) {
      if (o.isStatic || o.gone || o.kind === 'cat') continue
      let dx = o.position.x - x,
        dy = o.position.y - y,
        d = hypot(dx, dy) || 1
      if (d > r + max(o.w || 0, o.h || 0) * 0.25) continue
      const f = clamp(1 - d / (r + 60), 0.14, 1)
      Matter.Sleeping.set(o, false)
      Body.setVelocity(o, { x: (dx / d) * 15 * f, y: (dy / d - 1) * 10 * f })
      hurt(o, 22 * f)
    }
  }
  function hit({ pairs }) {
    for (const p of pairs) {
      let a = p.bodyA,
        b = p.bodyB,
        n = p.collision.normal
      if (a.gone || b.gone) continue
      const speed = abs((a.velocity.x - b.velocity.x) * n.x + (a.velocity.y - b.velocity.y) * n.y)
      if (speed < 1.6) continue
      for (const [o, other] of [
        [a, b],
        [b, a],
      ]) {
        if (o.kind === 'cat') {
          if (!o.bump && speed > 3) {
            if (o === active && o.position.x > 850) slow = max(slow, 0.125)
            o.bump = true
            shake = min(6, speed * 0.31)
            tone(164, 48, 0.18, 0.28)
            noise(0.13, 2100, 0.3)
          }
          continue
        }
        let amount =
          speed *
          (other.kind === 'cat'
            ? other.hero === 'bolt' && shot.used
              ? 2.1
              : 1.12
            : other.kind === 's'
              ? 1.35
              : 0.83)
        if (o.kind === 'bat' && other.kind === 'cat') amount += 6
        if (o.kind === 'bat' || amount > 2.8) hurt(o, amount)
      }
    }
  }
  function projectile(type, x, y, r, vx, vy) {
    let o = add(
      Bodies.circle(x, y, r, { density: 0.0021, frictionAir: 0, friction: 0.54, restitution: 0.29 }),
      'cat',
      { r, hero: type },
    )
    Body.setVelocity(o, { x: vx / 60, y: vy / 60 })
    Body.setAngularVelocity(o, 0.025)
    return o
  }
  function launch() {
    if (!aim || hypot(aim.x, aim.y) < 15 || aim.x < 4) {
      cancel()
      return
    }
    const type = queue.shift()
    chain = 0
    events = []
    shot = { type, used: false }
    active = projectile(type, X, Y, R, aim.x * force, -aim.y * force)
    aim = null
    first = false
    phase = 'flying'
    pid = null
    shotTime = quiet = endWait = 0
    trail = []
    twang()
    callOut(type)
    toast('Tap to ' + powers[type])
  }
  function power() {
    if (!active || shot.used || phase !== 'flying' || shotTime < 0.04 || !targets) return
    const { x, y } = active.position,
      v = active.velocity
    shot.used = true
    toast('')
    if (shot.type === 'fox') {
      remove(active)
      explode(x, y, 175)
    } else if (shot.type === 'ice') {
      for (let i of [-1, 1]) projectile('ice', x, y + i * 56, 21, v.x * 65, v.y * 60 + i * 290)
      burst(x, y, colors.ice)
      music([880, 1174, 1396])
      voice([820, 1100, 610], 0.17, 0.06, 0.12, 2300)
    } else {
      Body.setVelocity(active, { x: max(v.x * 1.45, 24), y: v.y * 0.56 })
      ring(x, y, '#fff7ae', 92)
      tone(240, 1550, 0.21, 0.2, 'triangle')
      noise(0.25, 3300, 0.26)
      voice([503, 929, 1170, 490], 0.27, 0, 0.16)
    }
  }
  function tick() {
    t += step / 1000
    if (t > noticeUntil && !$('#toast').hidden) toast('')
    shake *= 0.948
    slow = max(0, slow - 1 / 120)
    events = events.filter((e) => t - e.start < e.life)
    if (!reduced) {
      if (phase === 'flying' && active && active.position.x > 643)
        flyBy = max(flyBy, clamp((active.position.x - 643) / 450, 0, 1))
      const target = phase === 'flying' ? flyBy * (tall ? 0.49 : 0.245) : 0
      zoom += (target - zoom) * (target > zoom ? 0.056 : 0.11)
    }
    if (phase === 'ready' && t > cheerAt) {
      cheerAt = t + 10 + random() * 6
      if (shot) {
        voice([268, 462, 289], 0.122, 0, 0.08, 780)
        voice([263, 410, 211], 0.15, 0.135, 0.069, 855)
      }
    }
    for (let p of particles) {
      p.l -= step / 1000
      p.x += p.vx / 120
      p.y += p.vy / 120
      if (!p.text && !p.ring) p.vy += 8
    }
    particles = particles.filter((p) => p.l > 0)
    if (phase !== 'flying') return
    shotTime += 1 / 120
    Engine.update(engine, step)
    updateComet()
    let live = false,
      moving = false
    for (let o of all().slice()) {
      if (o.isStatic || o.gone) continue
      let { x, y } = o.position
      if (x > 1510 || x < -60 || y > 790) {
        if (y > 760) {
          burst(x, 772, '#8dffff')
          noise(0.23, 2000, 0.24)
        }
        remove(o)
        continue
      }
      if (o.kind === 'cat') {
        live = true
        if (active === o && (!trail.length || hypot(x - trail.at(-1).x, y - trail.at(-1).y) > 32))
          trail.push({ x, y })
        for (let coin of coins)
          if (!coin.taken && hypot(coin.x - x, coin.y - y) < o.r + 25) {
            coin.taken = true
            points(300, coin.x, coin.y)
            burst(coin.x, coin.y, '#ffcf18', 12, 160)
            const f = [784, 988, 1175][2 - coins.filter((item) => !item.taken).length]
            tone(f, f, 0.33, 0.225)
            tone(f * 1.5, f * 1.5, 0.29, 0.132, 'sine', 0.065)
            if (coins.every((item) => item.taken)) startComet(coin)
          }
        if (o.speed < 0.7 && shotTime > 0.6) o.still = (o.still || 0) + 1
        else o.still = 0
        if (o.still > 55) remove(o)
      }
      if (!o.isSleeping && (o.speed > 0.86 || abs(o.angularSpeed) > 0.055)) moving = true
    }
    coins = coins.filter((p) => !p.taken)
    if ((!active || !targets) && !$('#toast').hidden) toast('')
    quiet = moving ? 0 : quiet + 1 / 120
    if (!targets) {
      endWait += 1 / 120
      if (endWait > 1.13) finish()
      return
    }
    if (!comet && (shotTime > 6 || (shotTime > 0.62 && quiet > 0.43 && (!live || shotTime > 1.2)))) {
      for (let o of all().slice()) if (o.kind === 'cat') remove(o)
      if (!queue.length) finish()
      else {
        phase = 'ready'
        loadedAt = t
        flyBy = 0
        oldTrail = trail
        trail = []
        toast('')
        tone(410, 700, 0.15, 0.19, 'triangle')
        if (!chain) {
          voice([305, 480, 230], 0.165, 0.02, 0.11, 880)
          voice([280, 440, 205], 0.164, 0.18, 0.095, 815)
        }
      }
    }
  }
  function cancel() {
    pick = -1
    aim = null
    origin = null
    pid = null
    if (phase === 'aim') phase = 'ready'
  }
  function setAim(dx, dy) {
    dx = max(0, dx)
    dy = clamp(dy, -64, stretch)
    const length = hypot(dx, dy),
      f = min(1, stretch / (length || 1))
    aim = { x: dx * f, y: dy * f }
    phase = 'aim'
    const tension = Math.floor(min(length, stretch) / 17)
    if (creak !== tension) {
      creak = tension
      tone(88 + tension * 21, 143 + tension * 19, 0.103, 0.096, 'triangle')
      noise(0.08, 560 + tension * 91, 0.085)
    }
  }
  cv.onpointerdown = (e) => {
    if (screen || !e.isPrimary || e.button > 0 || !world) return
    unlock()
    document.activeElement?.blur()
    if (phase === 'flying') {
      power()
      return
    }
    if (pid != null) return
    pid = e.pointerId
    cv.setPointerCapture(pid)
    origin = [e.clientX, e.clientY]
    pick = queue.findIndex(
      (k, i) =>
        i > 0 && hypot(e.clientX - (ox + slot(i - 1) * s), e.clientY - (oy + (G - 29) * s)) < max(18, s * 37),
    )
    if (tall && queue.length > 1 && hypot(e.clientX - W / 2, e.clientY - H * 0.82) < min(H * 0.1, W * 0.21))
      pick = 99
    if (pick < 1) setAim(0, 0)
  }
  function move(e) {
    if (e.pointerId !== pid) return
    if (pick > 0 && hypot(origin[0] - e.clientX, origin[1] - e.clientY) < 9) return
    pick = -1
    let unit = tall && origin[1] > H * 0.62 ? min(0.86, H * 0.001) : max(0.46, min(s, 1.35))
    setAim((origin[0] - e.clientX) / unit, (e.clientY - origin[1]) / unit)
  }
  cv.onpointermove = move
  cv.onpointerup = (e) => {
    if (pid === e.pointerId) {
      move(e)
      if (pick > 0) {
        const i = pick
        cancel()
        swap(i === 99 ? 1 : i, i === 99)
      } else launch()
    }
  }
  cv.onpointercancel = cv.onlostpointercapture = (e) => {
    if (e.pointerId === pid) cancel()
  }
  cv.oncontextmenu = (e) => e.preventDefault()
  window.addEventListener('keydown', (e) => {
    if (!world) return
    if (e.key === 'Escape') {
      if (screen === 'pause') closePanel()
      else if (screen === 'levels') panel.querySelector('.big').click()
      else if (!screen) {
        if (phase === 'aim') cancel()
        else pause()
      }
      return
    }
    if (screen || (document.activeElement.tagName === 'BUTTON' && e.code === 'Space')) return
    if (e.key.startsWith('Arrow')) document.activeElement?.blur()
    if (e.code === 'KeyR') {
      start(lv)
      return
    }
    if (e.code === 'KeyQ') {
      unlock()
      swap(1, true)
      return
    }
    if (e.code === 'KeyP') {
      pause()
      return
    }
    if (e.code === 'Space') {
      e.preventDefault()
      if (e.repeat) return
      unlock()
      if (phase === 'flying') power()
      else if (aim) launch()
      else setAim(90, 76)
      return
    }
    if (e.key.startsWith('Arrow') && phase !== 'flying') {
      e.preventDefault()
      const { x, y } = aim || { x: 90, y: 76 },
        u = e.shiftKey ? 1 : 3
      setAim(
        x + u * ((e.key === 'ArrowLeft') - (e.key === 'ArrowRight')),
        y + u * ((e.key === 'ArrowUp') - (e.key === 'ArrowDown')),
      )
    }
  })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && world && !screen && phase !== 'ready') pause()
  })

  function paint(path, fill, stroke, w = 2) {
    if (fill) {
      c.fillStyle = fill
      c.fill(path)
    }
    if (stroke) {
      c.lineWidth = w
      c.strokeStyle = stroke
      c.stroke(path)
    }
  }
  function shape(d, ...style) {
    paint(new Path2D(d), ...style)
  }
  function box(x, y, w, h, r, ...style) {
    let p = new Path2D()
    p.roundRect(x, y, w, h, r)
    paint(p, ...style)
  }
  function oval(x, y, w, h, ...style) {
    let p = new Path2D()
    p.ellipse(x, y, w, h, 0, 0, TAU)
    paint(p, ...style)
  }
  function line(x, y, X, Y, color, width) {
    let p = new Path2D()
    p.moveTo(x, y)
    p.lineTo(X, Y)
    paint(p, null, color, width)
  }
  function grad(x, y, x1, y1, ...colors) {
    const g = c.createLinearGradient(x, y, x1, y1)
    colors.forEach((co, i) => g.addColorStop(i / (colors.length - 1), co))
    return g
  }
  function label(str, x, y, size, color = '#fff', edge = '#402647') {
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.font = size + 'px Lilita, sans-serif'
    c.lineWidth = size * 0.19
    c.strokeStyle = edge
    c.fillStyle = edge
    c.strokeText(str, x, y + size * 0.06)
    c.strokeText(str, x, y)
    c.fillStyle = color
    c.fillText(str, x, y)
  }
  function sparkle(x, y, r) {
    c.save()
    c.translate(x, y)
    c.scale(r, r)
    shape('M0 -1 Q.05 -.1 .75 0 Q.05 .08 0 1 Q-.07 .08 -.75 0 Q-.06 -.08 0 -1', '#fff')
    c.restore()
  }
  function coin(x, y, i) {
    c.save()
    c.translate(x, y + sin(t * 3 + i) * 4)
    let glow = c.createRadialGradient(0, 0, 7, 0, 0, 44)
    glow.addColorStop(0, '#fff793be')
    glow.addColorStop(1, '#ffff6000')
    oval(0, 0, 44, 44, glow)
    c.scale(0.96 + 0.04 * cos(t * 3 + i), 1)
    oval(0, 2, 22, 23, '#df6810', '#a6450b', 2.5)
    oval(0, -1, 22, 22, grad(0, -23, 0, 21, '#fffc99', '#ffcd00', '#ff9f03'), '#ffec49', 1.8)
    oval(0, 0, 16, 16, grad(0, -14, 0, 15, '#fa8403', '#ffb200', '#ffe321'), '#ec7800', 2)
    shape('M0 -13L4 -5L13 -4L6 3L8 12L0 8L-8 12L-6 3L-13 -4L-4 -5Z', '#fff06a', '#e89200', 1.7)
    shape('M-17 -9Q-12 -20 1 -19', null, '#fffcea', 3)
    sparkle(14, -15, max(0, sin(4 * t - i * 1.55)) * 13)
    c.restore()
  }
  function beam(w, h, k) {
    const x = -w / 2,
      y = -h / 2
    if (k === 'i') {
      box(x, y, w, h, 4, grad(x, y, w / 2, h / 2, '#ecffff', '#3ac1ff', '#87f7ff', '#25a5f5'), '#185079', 3.5)
      box(x + 3, y + 3, w - 6, h - 6, 2, null, '#b9ffff', 2.6)
      box(x + 6, y + 6, w - 12, h - 12, 1, '#159cdb52')
      c.save()
      c.beginPath()
      c.rect(x + 3, y + 3, w - 6, h - 6)
      c.clip()
      for (let i = x + 6; i < w / 2; i += 52) {
        line(i, y, i - 18, -y, '#ffffff88', 8)
        line(i + 9, y, i - 9, -y, '#ffffffbb', 3)
      }
      c.restore()
      line(x + 4, y + 4, x + w * 0.65, y + 4, '#fff', 3)
    } else if (k === 's') {
      box(x, y, w, h, 5, grad(x, y, x, -y, '#cce3ed', '#8ba9cb', '#50709d'), '#2d3554', 4)
      box(x + 4, y + 4, w - 8, h - 9, 3, '#94abc2')
      line(x + 6, y + 3, -x - 6, y + 3, '#ecfcff', 3)
      for (let a of [-1, 1]) {
        oval(a * (w / 2 - 12), 0, 5, 5, '#566889', '#33445c')
        oval(a * (w / 2 - 12) - 1, -1, 2, 2, '#d6ecf3')
      }
    } else {
      box(x, y, w, h, 4, grad(0, y, 0, -y, '#ffdd76', '#f69b39', '#c65a1c', '#8f370d'), '#60200e', 3.7)
      box(x + 3, y + 3, w - 6, h - 9, 3, grad(0, y, 0, -y, '#ffca61', '#e67e26', '#f99934'))
      line(x + 5, y + 3, -x - 5, y + 3, '#ffe187', 2.5)
      for (let i = 0; i < 3; i++) {
        let a = x + 5 + i * 17,
          b = y + 8 + i * 5
        shape(
          'M' + a + ' ' + b + 'q18 -4 35 -1t' + max(5, w - 92) + ' 0',
          null,
          i === 1 ? '#ffc154' : '#ad4d1c99',
          1.8,
        )
      }
      oval(w * 0.16, 1, 9, 3, '#c56926', '#ffbb4e', 1.4)
      oval(w * 0.16, 1, 5, 1.6, '#994614')
      for (let a of [x + 10, -x - 10]) {
        oval(a, -1, 3.6, 3.6, '#6e321b', '#ffce68', 1.2)
        oval(a - 1, -2, 1.6, 1.6, '#ffcb62')
      }
    }
  }
  function drawBlock(o) {
    let { w, h, kind: k } = o
    if (k === 'c' || k === 't') {
      let red = k === 't'
      box(-34, -34, 68, 68, 5, red ? '#ce2b18' : '#b85a1e', '#53210f', 4)
      for (let x = -29; x < 30; x += 15) box(x, -30, 14, 60, 1, red ? '#ec4123' : '#d97d2f', '#763118', 1.6)
      if (!red) {
        for (let a of [1, -1]) {
          c.save()
          c.rotate((a * PI) / 4)
          box(-39, -6, 78, 12, 1, '#ffac3f', '#934317', 2)
          line(-36, -4, 36, -4, '#ffde77', 2)
          c.restore()
        }
      }
      box(-30, -30, 60, 60, 2, null, red ? '#ff7142' : '#ffad41', 7)
      box(-26, -26, 52, 52, 1, null, '#843413', 2)
      for (let a of [-30, 30]) for (let b of [-30, 30]) oval(a, b, 2.7, 2.7, '#5a2615')
      if (red) {
        box(-35, -14, 70, 28, 2, '#fff2b7', '#8e3315')
        label('TNT', 0, 1, 23, '#ff4e1e', '#6f1a0c')
      }
    } else {
      if (w < h) {
        c.rotate(PI / 2)
        ;[w, h] = [h, w]
      }
      beam(w, h, k)
    }
    if (o.damage > 0.7) shape('M-9 -14L-2 -6L-7 0L4 4L-3 13M-7 0L-15 3', null, '#352032aa', 2.7)
  }
  function character(type, x, y, r, angle = 0, breathe = 0) {
    c.save()
    c.translate(x, y)
    c.rotate(angle)
    const bat = type === 'bat',
      w = r * (bat ? 2.69 : 2.23),
      h = r * (bat ? 2.16 : 2.28) * (1 + breathe)
    c.drawImage(img[type], -w / 2, r - h, w, h)
    c.restore()
  }
  function sling() {
    const x = aim ? -aim.x : 0,
      y = aim ? aim.y : 0,
      loaded = phase !== 'flying' && queue.length
    c.save()
    c.translate(X, Y)
    oval(0, 155, 47, 8, '#51271066')
    const stick = (path, w) => {
      shape(path, null, '#492012', w + 8)
      shape(path, null, '#8e3815', w)
      shape(path, null, '#cf641d', w - 8)
      c.save()
      c.translate(-4, -1)
      shape(path, null, '#f59c37', w * 0.36)
      c.translate(-3, 0)
      shape(path, null, '#ffcf69', w * 0.11)
      c.restore()
    }
    function wrap(a, ang) {
      c.save()
      c.translate(a, 0)
      c.rotate(ang)
      oval(0, -13, 14, 7, '#ffc867', '#5e2a15', 3)
      oval(0, -13, 7, 3, null, '#c17429')
      for (let i = -1; i <= 1; i++)
        box(
          -17,
          i * 8,
          34,
          9,
          4,
          grad(-15, 0, 15, 0, '#c86d1e', '#ffe167', '#ffb72d', '#c25113'),
          '#723613',
          1.7,
        )
      c.restore()
    }
    function rubber(a, b, d, e) {
      line(a, b, d, e, '#561722', 15)
      line(a, b - 1, d, e - 1, '#b92429', 10)
      line(a, b - 4, d, e - 4, '#f55b33', 3)
    }
    stick('M0 147 Q6 114 -1 67 Q31 51 40 -6', 26)
    wrap(40, 0.2)
    if (loaded) {
      rubber(41, 6, x, y + 8)
      const hop = reduced || aim ? 0 : clamp(1 - (t - loadedAt) * 3.3, 0, 1)
      character(
        queue[0],
        x - 98 * hop,
        y + hop * 120 - 80 * sin(hop * PI),
        36 - hop * 7,
        aim ? -aim.y * 0.002 : -hop * 2.3,
        sin(t * 3.5) * 0.018,
      )
      if (aim) {
        rubber(-40, 7, x - 14, y + 18)
        line(x - 19, y + 6, x - 12, y + 24, '#572116', 10)
      } else rubber(-39, 7, -28, 16)
    } else {
      const w = sin(shotTime * 50) * 39 * Math.exp(-shotTime * 8)
      rubber(-40, 6, w, 6 - w * 0.45)
      rubber(w, 6 - w * 0.45, 40, 6)
    }
    stick('M0 70 Q-31 58 -41 -6', 24)
    wrap(-41, -0.24)
    for (let i = 0; i < 4; i++) {
      c.save()
      c.translate(0, 75 + i * 7)
      c.rotate(-0.14 + i * 0.035)
      box(-18, -3, 36, 8, 4, grad(-18, 0, 18, 0, '#9c341c', '#ff6651', '#e22423', '#9a1616'), '#662119', 2)
      c.restore()
    }
    shape('M-12 82Q-42 76 -58 89L-45 91L-52 102Q-34 92 -13 92Z', '#ff3828', '#701a18', 3)
    line(-6, 108, -6, 131, '#ffbe50', 2)
    c.restore()
    queue.forEach((k, i) => {
      if (!i && loaded) return
      let index = i - (loaded ? 1 : 0),
        x = slot(index)
      oval(x, G, 37, 7, '#4c27165c')
      const bouncing = reduced ? 0 : max(0, cos(t * 3 + i * 2)) ** 14
      character(
        k,
        x,
        G - 29 - bouncing * 6,
        pick === i ? 33 : 29,
        0.09 * bouncing,
        0.025 * sin(t * 3 + i * 2),
      )
    })
  }
  function hint() {
    if (tall || !first || phase !== 'ready' || lv !== 0) return
    c.save()
    c.translate(X, Y - 123 + sin(t * 2.4) * 5)
    c.rotate(-0.07)
    label('Pull back!', -30, -18, 39)
    let arrow = 'M-22 10Q-72 8 -93 52L-105 41L-103 76L-69 61L-85 57Q-68 22 -22 10Z'
    shape(arrow, '#fff', '#422642', 5)
    c.restore()
  }
  function island(left) {
    let a = left ? 415 : 870,
      y = G
    c.save()
    c.translate(a, y)
    c.scale(left ? -1 : 1, 1)
    let clip = new Path2D(
      'M16 -70L3000 -70L3000 245L60 245L31 187L46 147L18 116L20 74Q-12 43 1 28L2 16Q2 2 16 -1Z',
    )
    c.clip(clip)
    c.fillStyle = grad(0, 160, 0, 430, '#873a21', '#46192b', '#231730')
    c.fillRect(0, 30, 3000, 2200)
    const w = left ? 1090 : 1240,
      h = w / 3
    for (let x = 0; x < (W / s + 1440) / 2; x += w) {
      c.drawImage(img.cliff, x - (left ? 0 : 320), -h * 0.204, w, h)
    }
    c.fillStyle = grad(0, 177, 0, 245, '#063c7200', '#0f8fbb73')
    c.fillRect(0, 177, 3000, 72)
    c.restore()
    c.save()
    c.translate(a, G)
    c.scale(left ? -1 : 1, 1)
    for (let i = 0; i < 30; i++) {
      let x = 59 + i * 38,
        y = 242 + sin(i * 2 + t * 2) * 3
      oval(x, y, 26, 4, '#adffff')
      oval(x + 6, y + 1.5, 23, 3, '#f1ffff')
      if (i % 2) oval(x - 14, y + 11, 18, 1.7, '#abffffaa')
    }
    c.restore()
  }
  function bg() {
    let scale = max(W / 1672, H / 941),
      w = 1672 * scale,
      h = 941 * scale
    const horizon = oy + s * 620
    let y = clamp(horizon - h * 0.728, H - h, 0)
    if (tall) {
      h = H * 0.774
      w = h * 1.776
      y = 0
      c.drawImage(img.bay, 0, 0, 1672, 787, (W - w) * 0.42, y, w, (h * 787) / 941)
      c.drawImage(img.bay, 0, 786, 1672, 155, (W - w) * 0.42, (h * 786) / 941, w, H - (h * 786) / 941)
      c.fillStyle = grad(0, H * 0.69, 0, H, '#0583b400', '#0064a7c9', '#014679')
      c.fillRect(0, H * 0.69, W, H * 0.31)
    } else c.drawImage(img.bay, (W - w) * 0.5, y, w, h)
    for (let i = 0; i < 26; i++) {
      let x = ((i * 0.618) % 1) * W,
        yy = y + h * (0.737 + ((i * 0.173) % 0.26)),
        v = sin(t * 2.1 + i * 97)
      if (v > 0.58) sparkle(x, yy, (v - 0.58) * 21 * s)
    }
  }
  function portraitControl() {
    const mid = W / 2,
      cy = H * 0.82,
      r = min(H * 0.094, W * 0.196),
      flying = phase === 'flying'
    if (first && phase === 'ready' && !events.length) {
      c.save()
      c.translate(mid, H * 0.267)
      c.rotate(-0.06)
      const z = min(W * 0.132, H * 0.07)
      label(
        'SLINGTAILS',
        0,
        0,
        z,
        grad(0, -z * 0.48, 0, z * 0.38, '#fffbc7', '#ffe02c', '#ff9918'),
        '#702d18',
      )
      c.restore()
      label('Knock out every bat!', mid, H * 0.337, min(W * 0.055, H * 0.031))
    }
    if (flying && (!active || !targets)) return
    if (!events.length && !first && phase === 'ready' && coins.length)
      label(coins.length + ' more for Star Strike!', mid, H * 0.285, min(28, W * 0.063), '#fff285')
    let type = flying ? shot.type : queue[0]
    if (!type) return
    let x = mid - ((aim?.x || 0) * r) / 155,
      y = cy + ((aim?.y || 0) * r) / 155
    oval(mid, cy, r, r, '#0b315c69', '#c5fcffcc', 2)
    oval(mid, cy, r * 0.88, r * 0.88, null, '#b7fcff52', 1)
    if (aim) line(mid, cy, x, y, '#ffdc43', 9)
    oval(x, y, r * 0.52, r * 0.52, '#103f64aa', '#fffeeb', 2.4)
    character(type, x, y, r * 0.38)
    const caption = aim
      ? 'Release to launch'
      : flying
        ? shot.used
          ? 'Power used'
          : 'Tap to ' + powers[type]
        : queue.length > 1
          ? 'Drag to aim · Tap to swap'
          : 'Drag to aim'
    label(caption, mid, H * 0.944, min(W * 0.053, 24, H * 0.03))
  }
  function goldStar(x, y, r, angle = 0) {
    c.save()
    c.translate(x, y)
    c.rotate(angle)
    let p = new Path2D()
    for (let i = 0; i < 10; i++) {
      const a = PI * 0.2 * i - PI * 0.5,
        s = i % 2 ? 0.52 * r : r
      p.lineTo(cos(a) * s, sin(a) * s)
    }
    p.closePath()
    paint(p, grad(0, -r, 0, r, '#fffedc', '#ffde19', '#ff7817'), '#99390a', r * 0.105)
    c.scale(0.77, 0.77)
    paint(p, null, '#fff582', r * 0.103)
    c.restore()
  }
  function glow(x, y, r, hex) {
    let g = c.createRadialGradient(x, y, 1, x, y, r)
    g.addColorStop(0, hex + 'dc')
    g.addColorStop(1, hex + '00')
    oval(x, y, r, r, g)
  }
  function missile() {
    if (!comet) return
    const { x, y } = comet
    glow(x, y, 114, '#ffbc05')
    const u = (t - comet.born) / 0.52
    for (let i = 1; i <= 8; i++) {
      const a = u - i * 0.02
      if (a <= 0) continue
      const from = comet.origin
      const xp = from.x + (x - from.x) * (a / u) ** 2,
        yp = from.y + ((y - from.y - 64 * sin(u * PI)) * a) / u + 64 * sin(a * PI)
      c.globalAlpha = 1 - i / 9
      oval(xp, yp, 37 - i * 3, 37 - i * 3, '#ffb521')
      sparkle(xp + sin(i * 2) * 21, yp + cos(i) * 24, 11)
    }
    c.globalAlpha = 1
    goldStar(x, y, 47 * min(1, u * 4), t * 6)
    sparkle(x - 9, y - 13, 13)
  }
  function ribbon(o) {
    if (o.bump || o.speed < 5 || reduced) return
    const { x, y } = o.position,
      theta = Math.atan2(o.velocity.y, o.velocity.x)
    c.save()
    c.translate(x, y)
    c.rotate(theta)
    const wide = o.hero === 'bolt' && shot.used
    const length = wide ? 209 : 125
    const ink = colors[o.hero]
    const g = grad(-length, 0, 0, 0, ink + '00', ink + '93', ink)
    for (let j = -1; j <= 1; j++) {
      let a = j * o.r * 0.49
      line(-length + (j + 1) * 11, a * 1.42, 0, a, g, wide ? 18 : 14)
    }
    line(-length * 0.76, 0, 0, 0, grad(-length * 0.76, 0, 0, 0, '#ffffff00', '#fffba5', '#fff'), 10)
    for (let i = 0; i < 5; i++) {
      const u = (i * 0.21 + t * 3) % 1
      c.globalAlpha = 1 - u
      sparkle(-length * u, sin(i * 46) * o.r, 10)
    }
    c.restore()
  }
  function skyLife() {
    if (reduced) return
    for (let i = 0; i < 4; i++) {
      const x = ((t * 24 + W * 0.63 + i * 34) % (W + 200)) - 80
      const y = H * (tall ? 0.396 : 0.225) + sin(i * 1.45) * 12 + sin(t * 0.7 + i) * 5
      const wing = sin(t * 4.8 + i) * 4
      const r = clamp(s * 0.85, 0.5, 1.35)
      c.save()
      c.translate(x, y)
      c.scale(r, r)
      shape(
        'M-12 ' + wing + ' Q-7 ' + (wing - 4) + ' 0 3 Q6 ' + (wing - 4) + ' 12 ' + wing,
        null,
        '#2588bf8a',
        3,
      )
      c.restore()
    }
  }
  function feedback() {
    if (!events.length) return
    const e = events[0],
      a = (t - e.start) / e.life
    const x = W * 0.5,
      y = tall ? H * 0.28 : max(H * 0.184, 76),
      r = clamp(W * 0.038, 32, 58)
    c.save()
    c.translate(x, y)
    c.rotate(-0.054)
    const f = reduced ? 1 : min(1, a * 9 + 0.22) + 0.19 * sin(15 * a) * max(0, 1 - 3 * a)
    c.scale(f, f)
    c.globalAlpha = clamp((1 - a) * 5, 0, 1)
    label(e.msg, 0, 0, r, e.color, '#48204a')
    const span = c.measureText(e.msg).width * 0.54
    sparkle(-span - 9, -8, r * 0.39)
    sparkle(span + 6, 7, r * 0.31)
    c.restore()
  }
  function coinGoal() {
    if (tall || phase !== 'ready' || !coins.length || W < 600 || events.length) return
    const x = 660,
      y = G + 90
    const pulse = sin(t * 3)
    c.save()
    c.translate(x, y)
    box(-180, -26, 360, 52, 26, '#074779b8', '#afffffcc', 2)
    goldStar(-147, 0, 21, pulse * 0.08)
    const msg = coins.length === 3 ? '3 coins for Star Strike!' : coins.length + ' more for Star Strike!'
    label(msg, 15, 0, 27, '#fff9c9', '#143259')
    c.restore()
  }
  function draw() {
    c.setTransform(dpr, 0, 0, dpr, 0, 0)
    c.lineCap = 'round'
    c.lineJoin = 'round'
    bg()
    skyLife()
    const jolt = reduced ? 0 : shake * s
    c.save()
    c.translate(ox + jolt * (random() - 0.5), oy + jolt * (random() - 0.5))
    c.scale(s, s)
    if (zoom > 0.001) {
      c.translate(1390, 510)
      c.scale(1 + zoom, 1 + zoom)
      c.translate(-1390, -510)
    }
    island(true)
    island(false)
    coinGoal()
    c.globalAlpha = 0.46
    for (let p of oldTrail) oval(p.x, p.y, 3.6, 3.6, '#fff', '#287ac2', 1)
    c.globalAlpha = 1
    coins.forEach((p, i) => coin(p.x, p.y, i))
    for (let o of all()) {
      if (o.isStatic || o.kind === 'cat') continue
      let { x, y } = o.position
      c.save()
      c.translate(x, y)
      c.rotate(o.angle)
      if (o.kind === 'bat') {
        const jump = phase !== 'flying' && !reduced ? max(0, sin(t * 3.3 + x * 0.23)) ** 22 : 0
        oval(0, B, 30 - jump * 6, 5, '#4317424d')
        character('bat', 0, -jump * 7, B, 0.09 * jump, 0.025 * sin(t * 2 + x) + 0.03 * jump)
      } else drawBlock(o)
      c.restore()
    }
    if (aim && hypot(aim.x, aim.y) > 12) {
      for (let i = 1; i < 26; i++) {
        let u = i * 0.039,
          x = X + aim.x * force * u,
          y = Y - aim.y * force * u + (gravity * u * (u + 1 / 120)) / 2
        if (y > G || x > 1440) break
        let r = max(tall ? 5 : 3, 7 - i * 0.17)
        oval(x, y, r, r, '#ffffff', '#174b7999', 1.6)
      }
    }
    sling()
    hint()
    let i = 0
    for (let p of trail) {
      c.globalAlpha = 0.22 + 0.6 * (i++ / trail.length)
      oval(p.x, p.y, 4, 4, '#fff')
    }
    c.globalAlpha = 1
    for (let o of all())
      if (o.kind === 'cat') {
        const { x, y } = o.position
        ribbon(o)
        if (y < 0 - oy / s) label('▼', x, 28 - oy / s, 31, colors[o.hero])
        character(o.hero, x, y, o.r, o.angle)
      }
    missile()
    for (let p of particles) {
      if (p.text) continue
      c.save()
      c.translate(p.x, p.y)
      c.globalAlpha = min(1, p.l * 3)
      if (p.ring) oval(0, 0, p.ring * (1 - p.l / p.max), p.ring * (1 - p.l / p.max), null, p.color, p.l * 39)
      else {
        c.rotate(p.l * p.spin)
        if (p.color === '#fff6ba') sparkle(0, 0, p.r * 1.45)
        else box(-p.r / 2, -p.r / 2, p.r, p.r * 1.5, 2, p.color)
      }
      c.restore()
    }
    for (const p of particles)
      if (p.text && !(p.small && comet && t - comet.born > 0.09)) {
        c.globalAlpha = min(1, p.l * 4)
        label(p.text, p.x, p.y, p.small ? 27 : 32, p.small ? '#fff8c8' : '#fff783')
      }
    c.restore()
    if (tall) portraitControl()
    feedback()
  }
  function resize() {
    W = innerWidth
    H = innerHeight
    dpr = min(2, devicePixelRatio || 1)
    cv.width = round(W * dpr)
    cv.height = round(H * dpr)
    s = min(W / 1440, H / 730)
    ox = (W - 1440 * s) / 2
    oy = H * 0.75 - G * s
    tall = W / H < 0.81
    oy = clamp(H * 0.75 - G * s, -30 * s, H - 148 * s - G * s)
    if (tall) oy = H * 0.565 - G * s
    else if (W / H < 1.48) oy = H * 0.75 - G * s
    $('#toast').style.display = tall ? 'none' : ''
    if (pid != null) cancel()
  }
  function frame(now) {
    islandSong()
    const dt = clamp(now - prev || 0, 0, 70)
    prev = now
    if (!screen) {
      acc += dt * (slow > 0 && !reduced ? 0.48 : 1)
      while (acc >= step) {
        tick()
        acc -= step
        if (screen) break
      }
      draw()
    }
    requestAnimationFrame(frame)
  }
  Promise.all(
    Object.entries(url).map(async ([k, v]) => {
      img[k] = new Image()
      img[k].src = v
      await img[k].decode()
    }),
  ).then(() => {
    resize()
    start(0)
    bar.hidden = false
    window.addEventListener('resize', () => {
      resize()
      draw()
    })
    requestAnimationFrame(frame)
  }, () =>
    modal('error', 'Could not load', '<p>Check your connection and try again.</p>', [
      ['Reload', () => location.reload()],
    ]),
  )
})()
