/* Scroll walk-in: street -> doors -> chair.
   Tier 1  WebCodecs: every frame is decoded once, kept as JPEG, drawn on canvas with sub-frame blending.
   Tier 2  <video> seeking on an all-keyframe copy (older browsers, or opened from file://).
   Tier 3  Two stills cross-fading (no video support, or reduced motion).
   All three are driven by one eased scroll position, so scrolling back simply runs the film backwards. */
(() => {
  'use strict';
  const M = window.MEDIA || {};
  const src = (p) => M[p] || p;
  const WALK = src('assets/walk.mp4');
  const WALK_SEEK = src('assets/walk-seek.mp4');

  const root = document.documentElement;
  const track = document.querySelector('.walk');
  const stage = track.querySelector('.stage');
  const canvas = stage.querySelector('canvas');
  const ctx = canvas.getContext('2d', { alpha: false });
  const seekVideo = stage.querySelector('.seek');
  const endStill = stage.querySelector('.end-still');
  const idles = [...stage.querySelectorAll('.idle')];
  const cue = stage.querySelector('.cue');
  const payoff = stage.querySelector('.payoff');
  const bar = stage.querySelector('.load i');

  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const force = new URLSearchParams(location.search).get('tier'); // ?tier=2 or 3 to test the fallbacks
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

  let tier = 0, vw = 0, vh = 0, walkLen = 1, holdEnd = 1;
  let target = 0, p = 0, raf = 0, last = 0, dirty = true;

  /* ---------- layout ---------- */
  let layoutW = 0, layoutH = 0;
  function layout(forceIt) {
    const w = root.clientWidth, h = stage.offsetHeight;
    // iOS toolbars change the height a little on every scroll; ignore that
    if (!forceIt && w === layoutW && Math.abs(h - layoutH) < 120) return;
    layoutW = w; layoutH = h; vw = w; vh = h;
    walkLen = Math.round(vh * (reduced ? 0.6 : w < 768 ? 2.0 : 2.4));
    const hold = Math.round(vh * 0.45);
    track.style.height = walkLen + hold + vh * 2 + 'px'; // the last vh is covered by the sheet
    holdEnd = walkLen + hold + vh * 0.9;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const k = Math.min(dpr, 1920 / vw, 1600 / vh);
    canvas.width = Math.round(vw * k);
    canvas.height = Math.round(vh * k);
    const want = isTall();
    if (tier === 1 && store && store.tall !== want) loadFrames();
    dirty = true; onScroll();
  }
  const isTall = () => vw / vh < 0.75;

  /* Film is 16:9. In portrait the frame pans from 50% to 38% so the barber stays in view. */
  const anchor = () => (vw < 768 ? 0.5 - 0.12 * p : 0.5);

  /* ---------- tier 1: decoded frames ---------- */
  let store = null, job = 0;
  const bitmaps = new Map(), pending = new Set();
  const AHEAD = 8, BEHIND = 4, KEEP = 16;

  async function loadFrames() {
    const id = ++job;
    const s = { tall: isTall(), blobs: [], seq: [], thumbs: [], total: 0, done: false };
    // A phone in portrait only ever shows the middle of the film: store that part at full height.
    const crop = s.tall ? { x: 0.21, w: 0.51 } : { x: 0, w: 1 };
    const buf = await (await fetch(WALK)).arrayBuffer();
    if (id !== job) return;
    const { config, samples } = await demux(buf);
    s.total = samples.length;
    if (!(await VideoDecoder.isConfigSupported(config)).supported) throw new Error('codec');

    const W0 = config.codedWidth, H0 = config.codedHeight;
    const outH = s.tall || vw * (devicePixelRatio || 1) >= 1400 ? H0 : Math.min(H0, 720);
    const outW = Math.round((outH * W0) / H0 * crop.w);
    const work = new OffscreenCanvas(outW, outH), wctx = work.getContext('2d', { alpha: false });
    const tiny = new OffscreenCanvas(32, 18), tctx = tiny.getContext('2d', { willReadFrequently: true });
    s.crop = crop;

    let queue = Promise.resolve(), waiting = 0, failed = null;
    const dec = new VideoDecoder({
      output(frame) {
        waiting++;
        queue = queue.then(async () => {
          try {
            if (id !== job) return;
            const fw = frame.displayWidth, fh = frame.displayHeight;
            wctx.drawImage(frame, -crop.x * outW / crop.w, 0, outW / crop.w, outH);
            tctx.drawImage(frame, 0, 0, fw, fh, 0, 0, 32, 18);
            s.thumbs.push(tctx.getImageData(0, 0, 32, 18).data);
            s.blobs.push(await work.convertToBlob({ type: 'image/jpeg', quality: 0.9 }));
            s.seq.push(s.blobs.length - 1);
            bar.style.transform = `scaleX(${s.blobs.length / s.total})`;
          } catch (e) { failed = e; } finally { frame.close(); waiting--; }
          if (s.blobs.length === 1 && id === job) swapIn(s);
          dirty = true; wake();
        });
      },
      error(e) { failed = e; }
    });
    dec.configure(config);
    for (const x of samples) {
      // Back-pressure: Safari stalls if too many decoded frames are held open
      while ((waiting > 3 || dec.decodeQueueSize > 6) && !failed) await new Promise((r) => setTimeout(r, 4));
      if (failed || id !== job) break;
      dec.decode(new EncodedVideoChunk({
        type: x.is_sync ? 'key' : 'delta',
        timestamp: (x.cts * 1e6) / x.timescale, duration: (x.duration * 1e6) / x.timescale, data: x.data
      }));
    }
    if (!failed && id === job) await dec.flush();
    await queue;
    if (dec.state !== 'closed') dec.close();
    if (failed) throw failed;
    if (id !== job) return;
    s.seq = dropRepeats(s.thumbs);
    s.thumbs = null; s.done = true;
    stage.classList.add('ready');
    dirty = true; wake();
  }

  function swapIn(s) {
    bitmaps.forEach((b) => b.close()); bitmaps.clear(); pending.clear();
    store = s; tier = 1;
  }

  function demux(buf) {
    return new Promise((ok, no) => {
      const f = MP4Box.createFile(), samples = [];
      let config, want;
      f.onError = no;
      f.onReady = (info) => {
        const t = info.videoTracks[0]; want = t.nb_samples;
        const entry = f.getTrackById(t.id).mdia.minf.stbl.stsd.entries[0];
        const box = entry.avcC || entry.hvcC || entry.vpcC;
        config = { codec: t.codec, codedWidth: t.video.width, codedHeight: t.video.height };
        if (entry.avcC || entry.hvcC) {
          const ds = new DataStream(undefined, 0, DataStream.BIG_ENDIAN);
          box.write(ds); config.description = new Uint8Array(ds.buffer, 8);
        }
        f.setExtractionOptions(t.id, null, { nbSamples: 1000 });
        f.start();
      };
      f.onSamples = (_i, _u, list) => { samples.push(...list); if (samples.length >= want) ok({ config, samples }); };
      buf.fileStart = 0; f.appendBuffer(buf); f.flush();
    });
  }

  /* Near-identical neighbours would read as a stutter: leave them out of the sequence. */
  function dropRepeats(t) {
    const d = t.map((a, i) => {
      if (!i) return Infinity;
      let sum = 0; for (let k = 0; k < a.length; k += 4) sum += Math.abs(a[k] - t[i - 1][k]) + Math.abs(a[k + 1] - t[i - 1][k + 1]) + Math.abs(a[k + 2] - t[i - 1][k + 2]);
      return sum;
    });
    return t.map((_, i) => i).filter((i) => i === 0 || i >= t.length - 1 || d[i] >= 0.25 * Math.min(d[i - 1], d[i + 1]));
  }

  function need(i) {
    if (bitmaps.has(i) || pending.has(i) || !store.blobs[i]) return;
    pending.add(i);
    const s = store;
    createImageBitmap(s.blobs[i]).then((b) => {
      if (s !== store) return b.close();
      pending.delete(i); bitmaps.set(i, b); dirty = true; wake();
    }, () => pending.delete(i));
  }

  let dir = 1;
  function drawFrames() {
    const s = store, lastIdx = s.done ? s.seq.length - 1 : s.total - 1;
    const f = Math.min(p * lastIdx, s.seq.length - 1);
    const a = Math.floor(f), b = Math.min(a + 1, s.seq.length - 1), mix = f - a;
    const lo = a - (dir > 0 ? BEHIND : AHEAD), hi = a + (dir > 0 ? AHEAD : BEHIND);
    need(s.seq[a]); need(s.seq[b]);
    for (let k = 1; k <= AHEAD; k++) for (const j of [a + k, a - k]) if (j >= lo && j <= hi && s.seq[j] !== undefined) need(s.seq[j]);
    if (bitmaps.size > KEEP) for (const [i, bmp] of bitmaps) if (i < s.seq[Math.max(lo, 0)] || i > s.seq[Math.min(hi, s.seq.length - 1)]) { bmp.close(); bitmaps.delete(i); }

    let A = bitmaps.get(s.seq[a]);
    if (!A) { // nearest decoded frame while the exact one is on its way
      let best = Infinity;
      for (const [i, bmp] of bitmaps) { const dd = Math.abs(i - s.seq[a]); if (dd < best) { best = dd; A = bmp; } }
      if (!A) return false;
      paint(A, 1); return false;
    }
    paint(A, 1);
    const B = bitmaps.get(s.seq[b]);
    if (B && mix > 0.01) paint(B, mix);
    return true;
  }

  function paint(img, alpha) {
    const { x: cx, w: cw } = store.crop, cwid = canvas.width, chei = canvas.height;
    const fullW = img.width / cw, scale = Math.max(cwid / fullW, chei / img.height);
    const left = (cwid - fullW * scale) * anchor() + cx * fullW * scale;
    const top = (chei - img.height * scale) / 2;
    ctx.globalAlpha = alpha;
    ctx.drawImage(img, left, top, img.width * scale, img.height * scale);
    ctx.globalAlpha = 1;
  }

  /* ---------- tier 2: seeking ---------- */
  let seekTo = -1;
  function startSeek() {
    if (!seekVideo.canPlayType('video/mp4')) return startStill();
    tier = 2;
    seekVideo.preload = 'auto';
    // Loaded whole where possible: seeking must not depend on the server supporting range requests
    if (location.protocol === 'file:' || M['assets/walk-seek.mp4']) seekVideo.src = WALK_SEEK;
    else fetch(WALK_SEEK).then((r) => { if (!r.ok) throw 0; return r.blob(); }).then((b) => { seekVideo.src = URL.createObjectURL(b); seekVideo.load(); }, startStill);
    seekVideo.addEventListener('error', startStill, { once: true });
    seekVideo.addEventListener('loadeddata', () => { stage.classList.add('seeking', 'ready'); dirty = true; wake(); }, { once: true });
    seekVideo.addEventListener('seeked', () => { dirty = true; wake(); });
    // Older iOS shows no frame until the video has been played once
    const prime = () => seekVideo.src && seekVideo.play().then(() => seekVideo.pause(), () => {});
    seekVideo.addEventListener('loadedmetadata', prime, { once: true }); addEventListener('touchend', prime, { once: true, passive: true });
    if (seekVideo.src) seekVideo.load();
  }
  function drawSeek() {
    if (!seekVideo.duration) return;
    seekVideo.style.objectPosition = anchor() * 100 + '% 50%';
    const t = p * (seekVideo.duration - 0.05);
    if (seekVideo.seeking || Math.abs(t - seekTo) < 0.012) return;
    seekTo = t; seekVideo.currentTime = t;
  }

  /* ---------- tier 3: stills ---------- */
  function startStill() { tier = 3; stage.classList.remove('seeking'); stage.classList.add('ready', 'still'); dirty = true; wake(); }

  /* ---------- idle loop at the chair: two players, cross-faded before the clip ends ---------- */
  const LOOP = 4.0;
  let cur = 0, atChair = false, idleRaf = 0;
  function play(v) { const r = v.play(); if (r) r.catch(() => {}); } // low-power mode: the last film frame simply stays
  function idleTick() {
    if (!atChair) return;
    const v = idles[cur], n = idles[1 - cur];
    if (v.currentTime > 0.03) v.classList.add('on');
    if (v.currentTime >= LOOP) {
      n.currentTime = 0; play(n);
      n.style.zIndex = 2; v.style.zIndex = 1; n.classList.add('on');
      cur = 1 - cur;
      setTimeout(() => { if (idles[cur] !== v) { v.classList.remove('on'); v.pause(); } }, 320);
    }
    idleRaf = requestAnimationFrame(idleTick);
  }
  function setChair(on) {
    if (on === atChair) return;
    atChair = on;
    stage.classList.toggle('at-chair', on);
    payoff.inert = !on;
    if (reduced || tier === 3) return;
    cancelAnimationFrame(idleRaf);
    if (on) { idles[cur].currentTime = 0; play(idles[cur]); idleRaf = requestAnimationFrame(idleTick); }
    else idles.forEach((v) => { v.classList.remove('on'); v.pause(); });
  }

  /* ---------- loop ---------- */
  let gone = false;
  function onScroll() {
    const y = scrollY;
    const t = clamp(y / walkLen);
    if (t !== target) { dir = t > target ? 1 : -1; target = t; }
    gone = y > holdEnd;
    wake();
  }
  function wake() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); } }
  function tick(now) {
    raf = 0;
    const dt = Math.min(now - last, 50); last = now;
    const before = p;
    p += (target - p) * (reduced ? 1 : 1 - Math.exp(-dt / 110)); // eases wheel steps, independent of refresh rate
    if (Math.abs(target - p) < 0.0004) p = target;
    if (p !== before || dirty) {
      dirty = false;
      if (tier === 1) { drawFrames(); if (bitmaps.size) stage.classList.add('drawn'); } else if (tier === 2) drawSeek();
      if (tier === 3) endStill.style.opacity = clamp((p - 0.35) / 0.3);
      cue.style.opacity = 1 - clamp(p / 0.06);
      root.style.setProperty('--brand', clamp((p - 0.1) / 0.1));
      root.classList.toggle('outside', p < 0.1);
    }
    setChair(p >= 0.995 && !gone);
    if (p !== target || dirty) raf = requestAnimationFrame(tick);
  }

  /* ---------- start ---------- */
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  if (!location.hash) scrollTo(0, 0);
  payoff.inert = true;
  layout(true);
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', () => layout(false));
  document.addEventListener('visibilitychange', () => { if (!document.hidden && atChair) { atChair = false; wake(); } });

  if (!reduced && force !== '3') idles.forEach((v) => { v.src = src('assets/idle.mp4'); v.load(); });

  const canDecode = 'VideoDecoder' in window && 'OffscreenCanvas' in window && 'createImageBitmap' in window
    && OffscreenCanvas.prototype.convertToBlob && (location.protocol !== 'file:' || M['assets/walk.mp4']);
  if (reduced || force === '3') startStill();
  else if (canDecode && force !== '2') loadFrames().catch((e) => { console.info('Frame decoding unavailable, seeking instead:', e && e.message); job++; store = null; stage.classList.remove('drawn'); bitmaps.forEach((b) => b.close()); bitmaps.clear(); startSeek(); });
  else startSeek();

  window.walkState = () => ({ tier, p, target, frames: store && store.seq.length, done: !!(store && store.done), atChair, cached: bitmaps.size });
})();
