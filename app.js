const INK = '#1a0620';
const RED = ['#ee2b2b', '#ff5140', '#a8121f', '#ffd0c4'];
const THROAT = [
  ['#ff4f8b', '#ff7dab', '#b8255c', '#ffe0ea'], ['#8b35d6', '#ab5cf0', '#5b1b98', '#ead0ff'],
  ['#2f6bff', '#5b8dff', '#1a3fb0', '#c4d6ff'], ['#ffb01f', '#ffcb4a', '#c26a00', '#fff3c9'],
];
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = id => document.getElementById(id);
const clamp = v => Math.max(0, Math.min(1, v));
const pointer = { x: innerWidth / 2, y: innerHeight / 3 };
addEventListener('pointermove', e => { pointer.x = e.clientX; pointer.y = e.clientY; });

/* ---------- shows move themselves down once they're over ---------- */
function retire(today = new Date().toLocaleDateString('sv')) { // 'sv' gives YYYY-MM-DD, local time
  const years = document.querySelector('.years');
  for (const gig of document.querySelectorAll('.next li')) {
    if (gig.dataset.last >= today) continue;
    const date = gig.querySelector('time').dateTime, year = date.slice(0, 4);
    let block = [...years.children].find(b => b.querySelector('h3').textContent === year);
    if (!block) {
      block = document.createElement('div');
      block.className = 'year';
      block.style.setProperty('--c', ['#ff1e9d', '#f5a000', '#00a862', '#ff6e5a', '#5b8dff'][(year - 2023) % 5]);
      block.innerHTML = `<h3>${year}</h3><ol></ol>`;
      years.prepend(block);
    }
    const row = document.createElement('li'), when = document.createElement('time');
    when.dateTime = date;
    const month = new Date(date).toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' }); // en-GB says "Sept"
    when.textContent = `${+date.slice(8)} ${month}`;
    row.append(when, ` ${gig.dataset.past}`);
    const list = block.querySelector('ol');
    list.insertBefore(row, [...list.children].find(li => li.querySelector('time').dateTime < date) || null);
    gig.remove();
  }
  if (!document.querySelector('.next li')) document.querySelector('.live > p').textContent = 'Nothing booked just now';
}
retire();

/* ---------- the the sleeve behind: sunburst sky, checkerboard floor ---------- */
const video = $('video');
const gl = video.getContext('webgl');
let uni;
if (gl) {
  const shader = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const program = gl.createProgram();
  gl.attachShader(program, shader(gl.VERTEX_SHADER, 'attribute vec2 p; void main(){ gl_Position = vec4(p,0,1); }'));
  gl.attachShader(program, shader(gl.FRAGMENT_SHADER, `
    precision mediump float;
    uniform vec2 size, mouse; uniform float t, dive, noise;
    void main(){
      vec2 p = (gl_FragCoord.xy - .5*size) / size.y;
      vec2 m = (mouse - .5*size) / size.y;
      const float horizon = -.17;
      vec3 ink = vec3(.10,.02,.13);
      vec2 q = p - vec2(m.x*.06, .06);
      q += .012*(1. + noise*5.)*vec2(sin(q.y*17. + t*2.), cos(q.x*15. - t*1.6));
      float a = atan(q.y, q.x), r = length(q);
      float rays = sin(a*22. + t*.5 + dive*5. + sin(r*7. - t)*.35);
      vec3 sky = mix(vec3(.96,.63,.0), vec3(1.,.43,.35), step(0., rays));
      vec2 cell = fract(gl_FragCoord.xy / (size.y/52.)) - .5;
      sky = mix(sky, mix(vec3(1.,.43,.35), vec3(.96,.63,.0), step(0., rays)), 1. - smoothstep(.16, .24, length(cell)));
      sky = mix(ink, sky, smoothstep(.05, .14, abs(rays)));
      sky = mix(sky, vec3(1.,.12,.62), noise * step(.5, fract(r*5. - t*2.)));
      float depth = .12 / max(horizon - p.y, .004);
      vec2 tile = vec2((p.x - m.x*.1) * depth * 9., depth * 7. + t*.7 + dive*9.);
      float check = mod(floor(tile.x) + floor(tile.y), 2.);
      vec3 floorCol = mix(ink, vec3(.0,.66,.38), check);
      floorCol = mix(vec3(.04,.33,.88), floorCol, smoothstep(.0, .07, horizon - p.y));
      vec3 c = p.y > horizon ? sky : floorCol;
      c = mix(c, ink, 1. - smoothstep(.002, .007, abs(p.y - horizon)));
      gl_FragColor = vec4(c, 1.);
    }`));
  gl.linkProgram(program);
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const at = gl.getAttribLocation(program, 'p');
  gl.enableVertexAttribArray(at);
  gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
  uni = Object.fromEntries(['size', 'mouse', 't', 'dive', 'noise'].map(n => [n, gl.getUniformLocation(program, n)]));
}

/* ---------- the voice: it says "ah" and can't stop ---------- */
let audio;
const echoes = []; // when each repetition starts, on the page clock
function shout() {
  audio ||= new AudioContext();
  audio.resume();
  [0, -1, -3, -5, -7, -8].forEach((semi, n) => {
    const when = audio.currentTime + .03 + n * .25;
    const osc = audio.createOscillator(), gain = audio.createGain();
    osc.type = 'sawtooth';
    const f = 165 * 2 ** (semi / 12);
    osc.frequency.setValueAtTime(f * 1.12, when);
    osc.frequency.exponentialRampToValueAtTime(f, when + .09);
    gain.gain.setValueAtTime(.001, when);
    gain.gain.exponentialRampToValueAtTime(.5 * .82 ** n, when + .03);
    gain.gain.exponentialRampToValueAtTime(.001, when + .23);
    for (const [hz, q] of [[750, 7], [1180, 9], [2700, 12]]) { // the shape of an "ah"
      const band = audio.createBiquadFilter();
      band.type = 'bandpass'; band.frequency.value = hz; band.Q.value = q;
      osc.connect(band).connect(gain);
    }
    gain.connect(audio.destination);
    osc.start(when); osc.stop(when + .25);
    echoes.push({ at: performance.now() + 30 + n * 250, n });
  });
}
$('shout').addEventListener('click', shout);

/* ---------- the mouth, drawn with ECHOLALIA's own lips ---------- */
const stage = $('mouth');
const g = stage.getContext('2d');

function eyeball(x, y, r, shut) {
  g.save();
  g.translate(x, y);
  g.scale(1, Math.max(.05, 1 - shut));
  const dot = (cx, cy, rad, fill) => { g.beginPath(); g.arc(cx, cy, rad, 0, 7); g.fillStyle = fill; g.fill(); };
  dot(0, 0, r, '#fff6e2');
  g.lineWidth = r * .09; g.strokeStyle = INK; g.stroke();
  const box = stage.getBoundingClientRect();
  const a = Math.atan2(pointer.y - box.top - y, pointer.x - box.left - x);
  const px = Math.cos(a) * r * .4, py = Math.sin(a) * r * .4;
  dot(px, py, r * .46, '#ff3d1f'); dot(px, py, r * .24, INK); dot(px - r * .1, py - r * .1, r * .08, '#fff');
  g.restore();
}

// ECHOLALIA's lips with a tidy set of teeth: every one the same width and length.
function smile(x, y, hw, open, colours) {
  const l = Lips.mouth(x, y, hw, open, colours, { tl: 0, ll: 0, smile: .06 });
  const w = hw * (1.04 - .16 * open);
  const gap = l.il(0) - l.iu(0);
  const count = 10, span = .74;
  const row = (edge, way, long) => {
    const path = new Path2D();
    const P = (u, v) => [x + u * w, y + v * hw];
    for (let i = 0; i < count; i++) {
      const a = -span + i * span * 2 / count, b = a + span * 2 / count;
      const r = (b - a) * .22, tip = u => edge(u) + way * long;
      path.moveTo(...P(a, edge(a) - way * .2));
      path.lineTo(...P(a, tip(a) - way * .03));
      path.quadraticCurveTo(...P(a, tip(a)), ...P(a + r, tip(a + r)));
      path.lineTo(...P(b - r, tip(b - r)));
      path.quadraticCurveTo(...P(b, tip(b)), ...P(b, tip(b) - way * .03));
      path.lineTo(...P(b, edge(b) - way * .2));
      path.closePath();
    }
    return path;
  };
  l.up = row(l.iu, 1, Math.min(.17, Math.max(.06, gap * .65)));
  l.lo = row(l.il, -1, Math.min(.14, Math.max(.04, gap * .4)));
  return l;
}

function swallow(x, y, hw, open, depth, time) {
  const colours = depth ? THROAT[(depth - 1) % THROAT.length] : RED;
  const lips = smile(x, y, hw, open, colours);
  Lips.drawLips(g, lips, { ink: INK, bare: depth > 0 });
  return lips;
}

function hero(now) {
  const box = $('gob').getBoundingClientRect();
  const p = clamp(-box.top / (box.height - innerHeight));
  const dpr = Math.min(devicePixelRatio, 2);
  const w = stage.clientWidth, h = stage.clientHeight;
  if (stage.width !== w * dpr || stage.height !== h * dpr) {
    stage.width = w * dpr; stage.height = h * dpr;
    video.width = w; video.height = h;
  }
  const time = still ? 0 : now / 1000;

  // how loud the mouth is being, from whichever repetition is sounding
  let level = 0;
  while (echoes.length && now - echoes[0].at > 900) echoes.shift();
  for (const e of echoes) {
    const age = now - e.at;
    if (age >= 0 && age < 230) level = Math.sin(age / 230 * Math.PI) * .85 ** e.n;
  }

  if (uni) {
    gl.viewport(0, 0, video.width, video.height);
    gl.uniform2f(uni.size, video.width, video.height);
    gl.uniform2f(uni.mouse, pointer.x, h - pointer.y);
    gl.uniform1f(uni.t, time); gl.uniform1f(uni.dive, p); gl.uniform1f(uni.noise, level);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  $('gob').style.setProperty('--p', p * p * 1.6);
  $('gob').classList.toggle('shouting', echoes.length > 0);

  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  const gnash = still || (time % 7) > .5 ? 0 : Math.abs(Math.sin(time * 25)) * .25; // every so often it chatters
  const open = clamp(.22 + .05 * Math.sin(time * 1.7) + gnash + level * .7 + p * 1.3);
  const hw = Math.min(w * .42, h * .48) * Math.exp(p * p * 2.6);
  const x = w / 2, y = h / 2;

  // each repetition leaves a smaller, fainter mouth flying outwards
  for (const e of echoes) {
    const age = (now - e.at) / 900;
    if (age < 0) continue;
    const side = e.n % 2 ? 1 : -1;
    g.globalAlpha = 1 - age;
    Lips.drawLips(g, smile(x + side * age * w * .45, y - age * h * (.1 + .06 * e.n), hw * .35 * (1 - .08 * e.n), .8 - age * .6, THROAT[e.n % 4]), { ink: INK });
    g.globalAlpha = 1;
  }

  const outer = swallow(x, y, hw, open, 0, time);
  // down the throat: mouths in mouths, and something at the bottom looking back
  const deep = clamp((open - .5) * 3);
  if (deep > 0) {
    g.save();
    g.clip(outer.inner);
    g.globalAlpha = deep;
    let size = hw, clipped = 0;
    for (let d = 1; d <= 4; d++) {
      size *= .5;
      const l = swallow(x, y + size * .16, size, clamp(.75 + .2 * Math.sin(time * 2 - d)), d, time);
      g.save(); g.clip(l.inner); clipped++;
    }
    const shut = (time % 4.3) < .16 ? 1 : 0;
    eyeball(x, y + size * .2, size * .42, shut);
    while (clipped--) g.restore();
    g.restore();
  }
}

/* ---------- a little mouth on every door ---------- */
const doors = [...document.querySelectorAll('nav a:not(.watch, .listen, .look)')].map((a, i) => {
  const door = { canvas: a.querySelector('canvas'), want: 0, open: .05, i };
  for (const [on, v] of [['pointerenter', 1], ['focus', 1], ['pointerleave', 0], ['blur', 0]]) a.addEventListener(on, () => door.want = v);
  return door;
});

function drawDoor(d, now) {
  const c = d.canvas, r = c.getBoundingClientRect();
  if (r.bottom < 0 || r.top > innerHeight) return;
  const dpr = Math.min(devicePixelRatio, 2), w = r.width, h = r.height;
  if (c.width !== Math.round(w * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
  const x = c.getContext('2d');
  x.setTransform(dpr, 0, 0, dpr, 0, 0);
  x.clearRect(0, 0, w, h);
  const idle = still || Math.sin(now / 700 + d.i * 2) < .9 ? 0 : .25;
  d.open += (Math.max(d.want, idle) - d.open) * .18;
  const chew = d.want && !still ? .12 * Math.sin(now / 70) : 0;
  Lips.drawLips(x, smile(w / 2, h * .46, w * .39, clamp(d.open * .8 + chew), RED), { ink: INK });
}

// The eye on the Look door watches whatever you're doing.
const peeper = document.querySelector('.peeper');
function peep() {
  const r = peeper.getBoundingClientRect();
  const dx = pointer.x - (r.x + r.width / 2), dy = pointer.y - (r.y + r.height / 2);
  const reach = Math.min(34, Math.hypot(dx, dy) / 6), a = Math.atan2(dy, dx);
  peeper.querySelector('.iris').style.translate = `${Math.cos(a) * reach}px ${Math.sin(a) * reach}px`;
}
addEventListener('pointermove', peep);
addEventListener('scroll', peep, { passive: true });

requestAnimationFrame(function frame(now) {
  if ($('gob').getBoundingClientRect().bottom > 0) hero(now);
  doors.forEach(d => drawDoor(d, now));
  requestAnimationFrame(frame);
});
