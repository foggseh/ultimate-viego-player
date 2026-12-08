/* the ultimate viego player: behaviour */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = a => a[Math.floor(Math.random() * a.length)];

  /* ================= AUDIO (all synthesized, no files) ================= */
  const Sfx = (() => {
    let ctx, master, noiseBuf, drone;
    let muted = localStorage.getItem('uvp-muted') === '1';

    function init() {
      if (ctx) { ctx.resume(); return; }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.6;
      const comp = ctx.createDynamicsCompressor();
      master.connect(comp).connect(ctx.destination);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const ok = () => ctx && ctx.state !== 'closed';

    function env(g, t, a, peak, dec) {
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(peak, t + a);
      g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
    }
    function osc(type, f, t, dur, peak, dest = master, a = 0.005) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type; o.frequency.setValueAtTime(f, t);
      env(g, t, a, peak, dur);
      o.connect(g).connect(dest); o.start(t); o.stop(t + a + dur + 0.05);
      return o;
    }
    function noise(t, dur, peak, filterType, freq, q = 1, dest = master) {
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = noiseBuf; f.type = filterType; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
      env(g, t, 0.004, peak, dur);
      s.connect(f).connect(g).connect(dest); s.start(t); s.stop(t + dur + 0.05);
      return f;
    }

    const api = {
      init,
      get muted() { return muted; },
      setMuted(m) {
        muted = m; localStorage.setItem('uvp-muted', m ? '1' : '0');
        if (ok()) master.gain.setTargetAtTime(m ? 0 : 0.6, ctx.currentTime, 0.05);
      },
      hit() {
        if (!ok()) return; const t = ctx.currentTime;
        noise(t, 0.045, 0.5, 'bandpass', 4200, 2.5);
        osc('square', 2400, t, 0.04, 0.08);
      },
      tick(p = 0) {
        if (!ok()) return; const t = ctx.currentTime;
        osc('sine', 600 + p * 900, t, 0.05, 0.12);
      },
      chime() {
        if (!ok()) return; const t = ctx.currentTime;
        [659.25, 987.77, 1318.5].forEach((f, i) => {
          osc('triangle', f, t + i * 0.09, 0.6, 0.22);
          osc('sine', f * 2, t + i * 0.09, 0.3, 0.05);
        });
      },
      boom() {
        if (!ok()) return; const t = ctx.currentTime;
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine'; o.frequency.setValueAtTime(160, t);
        o.frequency.exponentialRampToValueAtTime(32, t + 0.7);
        env(g, t, 0.01, 0.9, 1.3);
        o.connect(g).connect(master); o.start(t); o.stop(t + 1.5);
        noise(t, 0.5, 0.35, 'lowpass', 500);
      },
      whoosh() {
        if (!ok()) return; const t = ctx.currentTime;
        const f = noise(t, 0.55, 0.14, 'bandpass', 300, 1.2);
        f.frequency.exponentialRampToValueAtTime(2800, t + 0.45);
      },
      kaching() {
        if (!ok()) return; const t = ctx.currentTime;
        noise(t, 0.04, 0.5, 'highpass', 2500);           // "ka"
        osc('square', 180, t, 0.05, 0.15);
        [1568, 2093, 2637, 3136, 4186].forEach((f, i) => // "ching"
          osc('sine', f, t + 0.09 + i * 0.012, 0.9 - i * 0.1, 0.16 - i * 0.02));
      },
      airhorn(pattern = [0.11, 0.11, 0.11, 0.55]) {
        if (!ok()) return;
        let t = ctx.currentTime + 0.02;
        const shaper = ctx.createWaveShaper();
        const curve = new Float32Array(1024);
        for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; curve[i] = Math.tanh(x * 3.5); }
        shaper.curve = curve;
        const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1400; bp.Q.value = 0.6;
        const out = ctx.createGain(); out.gain.value = 0.32;
        shaper.connect(bp).connect(out).connect(master);
        pattern.forEach(len => {
          [466, 470, 698, 932].forEach(f => {
            const o = ctx.createOscillator(), g = ctx.createGain();
            o.type = 'sawtooth';
            o.frequency.setValueAtTime(f * 0.92, t);
            o.frequency.exponentialRampToValueAtTime(f, t + 0.04);
            g.gain.setValueAtTime(0, t);
            g.gain.linearRampToValueAtTime(0.35, t + 0.012);
            g.gain.setValueAtTime(0.35, t + len - 0.03);
            g.gain.linearRampToValueAtTime(0, t + len);
            o.connect(g).connect(shaper); o.start(t); o.stop(t + len + 0.02);
          });
          t += len + 0.06;
        });
      },
      drone() {
        if (!ok() || drone) return;
        const t = ctx.currentTime;
        const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.07, t + 4);
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380; lp.Q.value = 4;
        const lfo = ctx.createOscillator(), lfoG = ctx.createGain();
        lfo.frequency.value = 0.07; lfoG.gain.value = 220; lfo.connect(lfoG).connect(lp.frequency); lfo.start();
        [55, 55.35, 82.4, 110.2].forEach(f => {
          const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(lp); o.start();
        });
        const pad = ctx.createGain(); pad.gain.value = 0.25;
        [329.6, 440.4].forEach(f => { const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f; o.connect(pad); o.start(); });
        pad.connect(lp);
        lp.connect(g).connect(master);
        drone = g;
      }
    };
    return api;
  })();

  /* ================= small effects ================= */
  const flashEl = $('#flash');
  function flash() { if (reduced) return; flashEl.classList.remove('go'); void flashEl.offsetWidth; flashEl.classList.add('go'); }
  function shake(el = document.body) {
    if (reduced) return;
    el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake');
    setTimeout(() => el.classList.remove('shake'), 500);
  }
  function hitmarker(x, y) {
    const h = document.createElement('div'); h.className = 'hitmarker';
    h.style.left = x + 'px'; h.style.top = y + 'px';
    document.body.appendChild(h); setTimeout(() => h.remove(), 400);
  }
  function popword(x, y, text, color) {
    const p = document.createElement('div'); p.className = 'popword'; p.textContent = text;
    p.style.left = x + 'px'; p.style.top = (y - 20) + 'px'; if (color) p.style.color = color;
    document.body.appendChild(p); setTimeout(() => p.remove(), 1000);
  }

  /* ================= gate ================= */
  const gate = $('#gate'), timerEl = $('#gate-timer'), gateSub = $('#gate-sub');
  let entered = false, timerStart = performance.now();
  const TIMER = 12000, CIRC = 578;
  (function runTimer(now) {
    if (entered) return;
    const p = Math.min((now - timerStart) / TIMER, 1);
    timerEl.style.strokeDashoffset = CIRC * p;
    if (p >= 1) {
      gateSub.innerHTML = 'bro just click accept 😭<br>it\'s one button';
      timerStart = now;
    }
    requestAnimationFrame(runTimer);
  })(timerStart);

  function enter() {
    if (entered) return; entered = true;
    Sfx.init(); Sfx.chime();
    gate.classList.add('is-gone');
    document.body.classList.remove('locked');
    setTimeout(() => gate.remove(), 700);
    setTimeout(() => {
      document.body.classList.add('play');
      Sfx.boom(); Sfx.drone();
    }, 350);
    // foggs stamp lands: .35s + 1.75s delay + .45s anim
    setTimeout(() => { Sfx.airhorn(); Sfx.boom(); shake(); flash(); }, 350 + 2200);
  }
  $('#accept').addEventListener('click', enter);
  $('#accept').focus({ preventScroll: true });
  $('#decline').addEventListener('click', e => {
    e.currentTarget.textContent = 'Declining is not an option.';
    setTimeout(enter, 700);
  });

  /* ================= mute ================= */
  const muteBtn = $('#mute');
  function syncMute() {
    muteBtn.textContent = Sfx.muted ? '🔇' : '🔊';
    muteBtn.setAttribute('aria-pressed', String(Sfx.muted));
    muteBtn.setAttribute('aria-label', Sfx.muted ? 'Unmute sound' : 'Mute sound');
  }
  muteBtn.addEventListener('click', e => { e.stopPropagation(); Sfx.init(); Sfx.setMuted(!Sfx.muted); syncMute(); });
  syncMute();

  /* ================= hero title split ================= */
  const title = $('#hero-title');
  let idx = 0;
  title.innerHTML = title.textContent.trim().split(' ').map(w =>
    `<span class="word" aria-hidden="true">${[...w].map(c => `<span class="ch" style="--i:${idx++}">${c}</span>`).join('')}</span>`
  ).join(' ');

  /* ================= parallax ================= */
  const heroBg = $('.hero__bg'), finaleBg = $('.finale__bg');
  let ticking = false;
  function onScroll() {
    if (ticking || reduced) return; ticking = true;
    requestAnimationFrame(() => {
      const y = scrollY;
      if (y < innerHeight * 1.2) heroBg.style.translate = `0 ${y * 0.35}px`;
      const r = finaleBg.parentElement.getBoundingClientRect();
      if (r.top < innerHeight && r.bottom > 0) finaleBg.style.translate = `0 ${(r.top) * -0.2}px`;
      ticking = false;
    });
  }
  addEventListener('scroll', onScroll, { passive: true });

  /* ================= tilt ================= */
  if (!reduced && matchMedia('(hover: hover)').matches) {
    $$('.tilt').forEach(fig => {
      const img = fig.querySelector('img');
      fig.addEventListener('pointermove', e => {
        const r = fig.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
        img.style.transform = `rotateY(${x * 10}deg) rotateX(${-y * 10}deg) scale(1.06)`;
      });
      fig.addEventListener('pointerleave', () => { img.style.transform = ''; });
    });
  }

  /* ================= counters ================= */
  function runCount(el) {
    const to = parseFloat(el.dataset.to), dec = +(el.dataset.dec || 0);
    const suffix = el.dataset.suffix || '', dur = reduced ? 1 : 1400;
    const fmt = v => (dec ? v.toFixed(dec) : Math.round(v).toLocaleString('en-US')) + suffix;
    const t0 = performance.now(); let lastTick = 0;
    (function step(now) {
      const p = Math.min((now - t0) / dur, 1), e = 1 - Math.pow(2, -10 * p);
      el.textContent = fmt(to * (p === 1 ? 1 : e));
      if (now - lastTick > 75 && p < 1) { Sfx.tick(e); lastTick = now; }
      if (p < 1) requestAnimationFrame(step);
      else {
        el.textContent = fmt(to);
        const card = el.closest('.stat'); if (card) { card.classList.add('popped'); }
        Sfx.hit();
      }
    })(t0);
  }

  /* ================= reveal + section moments ================= */
  let lastWhoosh = 0;
  const io = new IntersectionObserver(entries => {
    entries.forEach(en => {
      if (!en.isIntersecting) return;
      const el = en.target; io.unobserve(el);
      el.classList.add('in');
      const now = performance.now();
      if (entered && now - lastWhoosh > 450 && !el.classList.contains('stat') && !el.classList.contains('quote')) { Sfx.whoosh(); lastWhoosh = now; }
      el.querySelectorAll('.count').forEach((c, i) => setTimeout(() => runCount(c), 200 + i * 120));
      if (el.classList.contains('destroy')) {
        [500, 800].forEach(d => setTimeout(() => Sfx.hit(), d + 250));
        setTimeout(() => { Sfx.hit(); Sfx.boom(); shake(el); }, 1450);
      }
      if (el.closest('#bag') && el.classList.contains('chapter__head')) bagMoment();
    });
  }, { threshold: 0.18, rootMargin: '0px 0px -8% 0px' });
  $$('.reveal').forEach((el, i) => {
    if (el.classList.contains('stat') || el.classList.contains('quote')) el.style.transitionDelay = (i % 3) * 110 + 'ms';
    io.observe(el);
  });

  /* ================= embers (soul wisps) ================= */
  const ec = $('#embers'), ex = ec.getContext('2d');
  let W, H, dpr, embers = [];
  function sizeEmbers() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    W = ec.width = innerWidth * dpr; H = ec.height = innerHeight * dpr;
    const n = reduced ? 0 : Math.round(Math.min(90, (innerWidth * innerHeight) / 16000));
    embers = Array.from({ length: n }, () => newEmber(true));
  }
  function newEmber(anywhere) {
    return { x: rand(0, W), y: anywhere ? rand(0, H) : H + 20, r: rand(0.8, 2.6) * dpr, vy: rand(0.25, 0.9) * dpr,
      sway: rand(0.4, 1.6), ph: rand(0, 6.28), a: rand(0.25, 0.85), gold: Math.random() < 0.12 };
  }
  let bagMode = false;
  function drawEmbers(t) {
    ex.clearRect(0, 0, W, H);
    ex.globalCompositeOperation = 'lighter';
    for (const e of embers) {
      e.y -= e.vy; e.x += Math.sin(t / 1400 + e.ph) * e.sway * 0.4;
      if (e.y < -20) Object.assign(e, newEmber(false));
      const gold = e.gold || bagMode;
      const g = ex.createRadialGradient(e.x, e.y, 0, e.x, e.y, e.r * 5);
      g.addColorStop(0, gold ? `rgba(255,220,130,${e.a})` : `rgba(140,255,220,${e.a})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ex.fillStyle = g; ex.beginPath(); ex.arc(e.x, e.y, e.r * 5, 0, 6.283); ex.fill();
    }
    ex.globalCompositeOperation = 'source-over';
    requestAnimationFrame(drawEmbers);
  }
  sizeEmbers(); addEventListener('resize', sizeEmbers);
  requestAnimationFrame(drawEmbers);

  /* ================= money rain ================= */
  const bag = $('#bag'), rc = $('#rain'), rx = rc.getContext('2d');
  let bills = [], rainVisible = false, rainLoop = false, rainTotal = 0, ambientRain = 0;
  function sizeRain() { const r = bag.getBoundingClientRect(); rc.width = r.width * dpr; rc.height = r.height * dpr; }
  function spawnBills(n, burst) {
    for (let i = 0; i < n; i++) bills.push({
      x: rand(0, rc.width), y: burst ? rand(-rc.height * 0.6, -20) : -40 * dpr,
      vy: rand(1.4, 3.2) * dpr, vx: rand(-0.6, 0.6) * dpr, rot: rand(0, 6.28), vr: rand(-0.04, 0.04),
      flip: rand(0, 6.28), vf: rand(0.04, 0.12), s: rand(0.8, 1.35) * dpr
    });
    startRain();
  }
  function drawBill(b) {
    const w = 54 * b.s, h = 25 * b.s;
    rx.save(); rx.translate(b.x, b.y); rx.rotate(b.rot); rx.scale(Math.cos(b.flip), 1);
    rx.fillStyle = '#7fb069'; rx.fillRect(-w / 2, -h / 2, w, h);
    rx.strokeStyle = '#3d6b2c'; rx.lineWidth = 1.5 * b.s; rx.strokeRect(-w / 2 + 3 * b.s, -h / 2 + 3 * b.s, w - 6 * b.s, h - 6 * b.s);
    rx.fillStyle = '#2f5a20'; rx.beginPath(); rx.arc(0, 0, h * 0.32, 0, 6.283); rx.fill();
    rx.fillStyle = '#d9f0c8'; rx.font = `bold ${h * 0.5}px Inter, sans-serif`; rx.textAlign = 'center'; rx.textBaseline = 'middle';
    rx.fillText('$', 0, 1); rx.restore();
  }
  function rainFrame() {
    rx.clearRect(0, 0, rc.width, rc.height);
    if (rainVisible && !reduced && ++ambientRain % 14 === 0) spawnBills(1, false);
    bills = bills.filter(b => b.y < rc.height + 60);
    for (const b of bills) {
      b.y += b.vy; b.x += b.vx + Math.sin(b.flip) * 0.6; b.rot += b.vr; b.flip += b.vf;
      drawBill(b);
    }
    if (bills.length || rainVisible) requestAnimationFrame(rainFrame); else rainLoop = false;
  }
  function startRain() { if (!rainLoop) { rainLoop = true; requestAnimationFrame(rainFrame); } }
  new IntersectionObserver(([en]) => {
    rainVisible = en.isIntersecting;
    bagMode = en.isIntersecting;
    if (rainVisible) { sizeRain(); startRain(); }
  }, { threshold: 0.05 }).observe(bag);
  addEventListener('resize', () => rainVisible && sizeRain());

  let bagDone = false;
  function bagMoment() {
    if (bagDone) return; bagDone = true;
    setTimeout(() => { Sfx.airhorn(); Sfx.kaching(); shake(); flash(); spawnBills(reduced ? 0 : 45, true); }, 250);
  }
  const rainTotalEl = $('#rain-total');
  $('#make-rain').addEventListener('click', e => {
    e.stopPropagation();
    const amt = Math.round(rand(800, 4200) / 100) * 100;
    rainTotal += amt; rainTotalEl.textContent = '$' + rainTotal.toLocaleString('en-US');
    Sfx.kaching(); spawnBills(reduced ? 0 : 35, true); shake(e.currentTarget);
    const r = e.currentTarget.getBoundingClientRect();
    popword(r.left + r.width / 2, r.top, '+$' + amt.toLocaleString('en-US'), '#f0c75e');
    if (rainTotal >= 50000 && !e.currentTarget.dataset.capped) {
      e.currentTarget.dataset.capped = '1'; e.currentTarget.textContent = 'OK YOU\'RE RICH NOW 💸';
      setTimeout(() => Sfx.airhorn([0.1, 0.1, 0.4]), 200);
    }
  });

  /* ================= runaway buttons ================= */
  $$('.runaway').forEach(btn => {
    let dx = 0, dy = 0, tries = 0;
    btn.addEventListener('pointerenter', e => {
      if (e.pointerType !== 'mouse') return;
      tries++;
      const r = btn.getBoundingClientRect();
      let nx = dx + (Math.random() < 0.5 ? -1 : 1) * rand(110, 200);
      let ny = dy + (Math.random() < 0.5 ? -1 : 1) * rand(40, 90);
      const left = r.left - dx + nx, top = r.top - dy + ny;
      if (left < 12 || left + r.width > innerWidth - 12) nx = dx - (nx - dx);
      if (top < 12 || top + r.height > innerHeight - 12) ny = dy - (ny - dy);
      dx = nx; dy = ny;
      btn.style.transform = `translate(${dx}px, ${dy}px) rotate(${rand(-12, 12)}deg)`;
      if (tries === 4) btn.textContent = btn.id === 'dodge' ? 'nope' : 'nice try';
      if (tries === 8) btn.textContent = 'just accept bro';
    });
  });
  $('#dodge').addEventListener('click', e => { e.stopPropagation(); e.currentTarget.textContent = 'dodging is for cowards'; lockIn(); });

  /* ================= finale ================= */
  const gg = $('#gg');
  function lockIn() {
    Sfx.init(); Sfx.boom(); Sfx.airhorn(); setTimeout(() => Sfx.kaching(), 500);
    flash(); shake();
    gg.classList.add('show'); gg.setAttribute('aria-hidden', 'false');
  }
  $('#lockin').addEventListener('click', e => { e.stopPropagation(); lockIn(); });
  gg.addEventListener('click', e => { e.stopPropagation(); gg.classList.remove('show'); gg.setAttribute('aria-hidden', 'true'); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && gg.classList.contains('show')) gg.click(); });

  /* ================= click anywhere: hitmarker ================= */
  const words = ['+1 LP', 'OUTPLAYED', 'SOUL HARVESTED', 'EZ', 'GANKED', '+300g', 'FIRST BLOOD', 'diff', 'CALCULATED', 'ACE'];
  let clicks = 0;
  document.addEventListener('click', e => {
    if (!entered || e.target.closest('button, a')) return;
    hitmarker(e.clientX, e.clientY); Sfx.hit();
    if (++clicks % 3 === 0) popword(e.clientX, e.clientY, pick(words));
  });
})();
