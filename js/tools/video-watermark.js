/* FreeXyra — video watermark remover: paint or box the logo, then inpaint every frame */
import { loadOpenCV } from '../opencv-loader.js';
import { setupDropZone, showError, formatBytes, baseName, setProgress, ICONS } from '../tool-utils.js';

const app = document.getElementById('app');
const $ = (s) => app.querySelector(s);
const make = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
const once = (el, ev) => new Promise((res, rej) => {
  el.addEventListener(ev, res, { once: true });
  el.addEventListener('error', () => rej(new Error('Your browser cannot decode this video.')), { once: true });
});
let urls = [];
document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: '/css/watermark.css' }));

function start() {
  urls.forEach(URL.revokeObjectURL); urls = [];
  app.innerHTML = `<div class="drop-zone" tabindex="0" role="button"><span class="dz-icon">${ICONS.upload}</span><h3>Drop a video here or click to browse</h3><p class="dz-hint">MP4, WebM or MOV up to 500 MB. Processed on your device.</p></div><input type="file" hidden>`;
  setupDropZone($('.drop-zone'), $('input'), { accept: 'video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov,.m4v', maxBytes: 500 * 1048576, onFiles: (f) => editor(f).catch((e) => showError(e.message)) });
}

async function editor(file) {
  const src = URL.createObjectURL(file); urls.push(src);
  const video = Object.assign(document.createElement('video'), { muted: true, playsInline: true, preload: 'auto', src });
  await once(video, 'loadeddata');
  const W = video.videoWidth, H = video.videoHeight, D = video.duration;
  if (!W || !Number.isFinite(D)) throw new Error('This video has no readable picture or duration.');

  app.innerHTML = `<div class="editor-toolbar">
      <button type="button" class="tool-btn active" data-mode="brush">Brush</button><button type="button" class="tool-btn" data-mode="box">Box</button>
      <label class="brush-size">Size <input type="range" id="size" min="5" max="100" value="30"></label>
      <label class="brush-size">Expand <input type="range" id="grow" min="0" max="30" value="8"></label>
      <div class="brush-size">Colour ${['#b21f35', '#00c853', '#2979ff', '#ffea00', '#d500f9'].map((c) => `<button type="button" data-color="${c}" aria-label="Colour ${c}" style="width:24px;height:24px;border-radius:50%;border:2px solid #fff;background:${c};cursor:pointer"></button>`).join('')}<input type="color" id="color" value="#b21f35" aria-label="Custom colour"></div>
      <button type="button" class="tool-btn" id="undo">Undo</button><button type="button" class="tool-btn" id="clear">Clear</button><button type="button" class="tool-btn" id="reset">Reset</button>
    </div>
    <p class="editor-hint">Mark the watermark with Brush or Box. Only edit videos you have the right to change.</p>
    <div id="stage" style="position:relative;width:fit-content;max-width:100%;margin:auto"></div>
    <label class="editor-hint" style="display:block">Preview frame <input type="range" id="seek" min="0" max="${D}" step="0.05" value="0" style="width:100%"></label>
    <div class="action-row"><button type="button" class="btn btn-primary" id="go">Remove Watermark</button></div>
    <div class="fc-progress" hidden><div class="fc-progress-track"><div class="fc-progress-fill"></div></div><p class="fc-progress-label" aria-live="polite"></p></div><div id="out"></div>`;

  const mask = make(W, H), m = mask.getContext('2d', { willReadFrequently: true });
  video.style.cssText = 'display:block;max-width:100%;max-height:560px';
  mask.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;opacity:.5;cursor:crosshair;touch-action:none';
  $('#stage').append(video, mask);
  let mode = 'brush', marks = [], live = null, busy = false;

  const paint = () => {
    m.clearRect(0, 0, W, H);
    for (const k of live ? [...marks, live] : marks) {
      m.fillStyle = m.strokeStyle = k.color;
      const [a, b] = [k.points[0], k.points[k.points.length - 1]];
      if (k.mode === 'box') { m.fillRect(a.x, a.y, b.x - a.x, b.y - a.y); continue; }
      m.lineWidth = k.size; m.lineCap = m.lineJoin = 'round';
      m.beginPath(); m.moveTo(a.x, a.y); k.points.forEach((p) => m.lineTo(p.x, p.y)); m.stroke();
    }
  };
  const point = (e) => { const r = mask.getBoundingClientRect(); return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height }; };
  mask.onpointerdown = (e) => {
    if (busy) return;
    mask.setPointerCapture(e.pointerId);
    live = { mode, color: $('#color').value, size: $('#size').value * W / mask.clientWidth, points: [point(e)] };
    paint();
  };
  mask.onpointermove = (e) => { if (live) { live.points.push(point(e)); paint(); } };
  mask.onpointerup = mask.onpointercancel = () => { if (live) { marks.push(live); live = null; paint(); } };
  app.querySelectorAll('[data-mode]').forEach((b) => b.onclick = () => {
    mode = b.dataset.mode;
    app.querySelectorAll('[data-mode]').forEach((x) => x.classList.toggle('active', x === b));
  });
  app.querySelectorAll('[data-color]').forEach((b) => b.onclick = () => { $('#color').value = b.dataset.color; });
  $('#undo').onclick = () => { marks.pop(); paint(); };
  $('#clear').onclick = () => { marks = []; paint(); };
  $('#reset').onclick = start;
  $('#seek').oninput = (e) => { video.currentTime = +e.target.value; };

  $('#go').onclick = async () => {
    const locked = app.querySelectorAll('button, input');
    busy = true; locked.forEach((el) => { el.disabled = true; });
    $('#out').innerHTML = '';
    try { await remove(file, src, mask, +$('#grow').value); } catch (e) { showError(e?.message || 'Processing failed. Try a smaller selection.'); }
    busy = false; locked.forEach((el) => { el.disabled = false; });
    $('.fc-progress').hidden = true;
  };
}

async function remove(file, src, mask, grow) {
  const W = mask.width, H = mask.height;
  const alpha = mask.getContext('2d').getImageData(0, 0, W, H).data;
  let x1 = W, y1 = H, x2 = -1, y2 = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (alpha[(y * W + x) * 4 + 3]) {
    x1 = Math.min(x1, x); x2 = Math.max(x2, x); y1 = Math.min(y1, y); y2 = Math.max(y2, y);
  }
  if (x2 < 0) throw new Error('Mark the watermark first with Brush or Box.');
  if (!window.MediaRecorder) throw new Error('This browser cannot export video. Use Chrome, Edge or Firefox.');

  // Only the area around the selection is inpainted, which keeps each frame fast.
  const pad = grow + 16;
  x2 = Math.min(W, x2 + 1 + pad); y2 = Math.min(H, y2 + 1 + pad);
  x1 = Math.max(0, x1 - pad); y1 = Math.max(0, y1 - pad);
  const bw = x2 - x1, bh = y2 - y1;
  const s = Math.min(1, Math.sqrt(120000 / (bw * bh)));
  const rw = Math.max(2, Math.round(bw * s)), rh = Math.max(2, Math.round(bh * s));
  const roi = make(rw, rh), r = roi.getContext('2d', { willReadFrequently: true });
  r.drawImage(mask, x1, y1, bw, bh, 0, 0, rw, rh);
  const area = r.getImageData(0, 0, rw, rh).data;

  const audio = new AudioContext();
  const video = Object.assign(document.createElement('video'), { playsInline: true, src });
  let cv, hole, rgb, stream, timer, onHide;
  const ready = once(video, 'loadeddata');
  ready.catch(() => {});
  try {
    await audio.resume();
    setProgress(document.querySelector('.fc-progress'), 1, 'Loading the inpainting engine…');
    cv = await loadOpenCV();
    await ready;
    hole = new cv.Mat(rh, rw, cv.CV_8UC1);
    for (let i = 0; i < rw * rh; i++) hole.data[i] = area[i * 4 + 3] ? 255 : 0;
    if (grow) {
      const d = 2 * Math.max(1, Math.round(grow * s)) + 1;
      const kernel = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(d, d));
      cv.dilate(hole, hole, kernel);
      kernel.delete();
    }
    const out = make(W - (W % 2), H - (H % 2)), g = out.getContext('2d');

    const draw = () => {
      g.drawImage(video, 0, 0);
      r.clearRect(0, 0, rw, rh);
      r.drawImage(out, x1, y1, bw, bh, 0, 0, rw, rh);
      const frame = cv.matFromImageData(r.getImageData(0, 0, rw, rh));
      rgb = rgb || new cv.Mat();
      const fixed = new cv.Mat();
      cv.cvtColor(frame, rgb, cv.COLOR_RGBA2RGB);
      cv.inpaint(rgb, hole, fixed, 3, cv.INPAINT_TELEA);
      cv.cvtColor(fixed, frame, cv.COLOR_RGB2RGBA);
      const pixels = new ImageData(new Uint8ClampedArray(frame.data), rw, rh);
      for (let i = 0; i < rw * rh; i++) pixels.data[i * 4 + 3] = hole.data[i];
      frame.delete(); fixed.delete();
      r.putImageData(pixels, 0, 0);
      g.drawImage(roi, x1, y1, bw, bh);
    };
    draw();

    const sound = audio.createMediaStreamDestination();
    audio.createMediaElementSource(video).connect(sound);
    stream = out.captureStream(30);
    sound.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
    const type = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/webm;codecs=vp9,opus', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t));
    const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 8000000 });
    const chunks = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const done = new Promise((res, rej) => {
      rec.onstop = res;
      const fail = (msg) => { clearInterval(timer); rej(new Error(msg)); };
      onHide = () => { if (document.hidden) fail('Export stopped because the tab was hidden. Keep it visible.'); };
      document.addEventListener('visibilitychange', onHide);
      rec.start(1000);
      video.play().then(() => {
        timer = setInterval(() => {
          try {
            draw();
            setProgress(document.querySelector('.fc-progress'), video.currentTime / video.duration * 100, 'Removing watermark… keep this tab visible');
            if (video.ended) { clearInterval(timer); rec.stop(); }
          } catch { fail('Could not process a frame. Try a smaller selection.'); }
        }, 1000 / 30);
      }, () => fail('The video could not be played.'));
    });
    await done;

    const blob = new Blob(chunks, { type: type.split(';')[0] });
    const url = URL.createObjectURL(blob); urls.push(url);
    const name = `${baseName(file.name)}-nowatermark.${type.includes('mp4') ? 'mp4' : 'webm'}`;
    document.getElementById('out').innerHTML = `<div class="result-card"><video controls playsinline src="${url}" style="max-width:100%"></video><p class="result-meta">${formatBytes(blob.size)}</p><a class="btn btn-primary" href="${url}">Download video</a></div>`;
    document.querySelector('#out a').download = name;
  } finally {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', onHide);
    stream?.getTracks().forEach((t) => t.stop());
    hole?.delete(); rgb?.delete();
    video.pause(); audio.close();
  }
}

start();
