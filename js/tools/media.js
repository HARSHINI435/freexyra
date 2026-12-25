import { setupDropZone, showError, formatBytes, baseName, setProgress, ICONS } from '../tool-utils.js';

const app = document.getElementById('app');
const tool = app.dataset.tool;
const urls = [];
const url = (blob) => { const u = URL.createObjectURL(blob); urls.push(u); return u; };
const $ = (s) => app.querySelector(s);
const val = (n) => $(`[name=${n}]`).value;
const num = (n, label, v, min, max, step = 1) =>
  `<div class="control"><label for="${n}">${label}</label><input id="${n}" name="${n}" type="number" value="${v}" min="${min}" max="${max}" step="${step}"></div>`;
const select = (n, label, opts) =>
  `<div class="control"><label for="${n}">${label}</label><select id="${n}" name="${n}">${opts.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></div>`;

function shell(html) {
  urls.splice(0).forEach(URL.revokeObjectURL);
  app.innerHTML = html + `<div class="fc-progress" hidden><div class="fc-progress-track"><div class="fc-progress-fill"></div></div><p class="fc-progress-label" aria-live="polite"></p></div><div id="out"></div>`;
}
function drop(accept, maxMB, onFiles, multiple = false) {
  shell(`<div class="drop-zone" tabindex="0" role="button"><span class="dz-icon">${ICONS.upload}</span><h3>Drop ${multiple ? 'files' : 'a file'} here or click to browse</h3><p class="dz-hint">Up to ${maxMB} MB${multiple ? ' each' : ''}. Processed on your device.</p></div><input type="file" hidden>`);
  setupDropZone($('.drop-zone'), $('input'), { accept, multiple, onFiles, maxBytes: maxMB * 1048576 });
}
function result(blob, name, preview = '') {
  const u = url(blob);
  $('#out').insertAdjacentHTML('beforeend', `<div class="result-card">${preview.replace('SRC', u)}<p class="result-meta"><strong></strong> ${formatBytes(blob.size)}</p><a class="btn btn-primary" href="${u}">Download</a></div>`);
  const card = $('#out').lastElementChild;
  card.querySelector('strong').textContent = name;
  card.querySelector('a').download = name;
}
function actions(label, run, reset) {
  $('#go').textContent = label;
  $('#reset').onclick = reset;
  $('#go').onclick = async () => {
    $('#go').disabled = $('#reset').disabled = true;
    $('#out').innerHTML = '';
    try { await run(); } catch (e) { showError(e.message || 'Processing failed.'); }
    $('.fc-progress').hidden = true;
    $('#go').disabled = $('#reset').disabled = false;
  };
}
const buttons = `<div class="action-row"><button class="btn btn-primary" id="go" type="button"></button><button class="btn" id="reset" type="button">Start over</button></div>`;
const once = (el, ev) => new Promise((res, rej) => { el.addEventListener(ev, res, { once: true }); el.addEventListener('error', () => rej(new Error('Your browser cannot decode this file.')), { once: true }); });
const cdn = (pkg) => import(/* @vite-ignore */ `https://cdn.jsdelivr.net/npm/${pkg}/+esm`).catch(() => { throw new Error('Could not load a required library. Check your connection and reload.'); });

/* ---------- Video tools ---------- */
const VIDEO = 'video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov,.m4v';

function videoStart() {
  drop(VIDEO, 500, async (file) => {
    const src = URL.createObjectURL(file);
    const probe = document.createElement('video');
    probe.preload = 'metadata';
    probe.src = src;
    try { await once(probe, 'loadedmetadata'); } catch (e) { URL.revokeObjectURL(src); return showError(e.message); }
    const { videoWidth: W, videoHeight: H, duration: D } = probe;
    if (!W || !Number.isFinite(D)) { URL.revokeObjectURL(src); return showError('This video has no readable picture or duration. Try an MP4 file.'); }
    const region = tool === 'crop' || tool === 'watermark';
    const fields = {
      trim: num('start', 'Start (seconds)', 0, 0, D, 0.1) + num('end', 'End (seconds)', D.toFixed(1), 0, D.toFixed(1), 0.1),
      compress: select('scale', 'Resolution', [[1, 'Original'], [0.75, '75%'], [0.5, '50%']]) + select('rate', 'Quality', [[2500000, 'High (2.5 Mbps)'], [1200000, 'Medium (1.2 Mbps)'], [600000, 'Small (0.6 Mbps)']]),
    }[tool] || num('x', 'Left %', tool === 'crop' ? 10 : 70, 0, 99) + num('y', 'Top %', tool === 'crop' ? 10 : 85, 0, 99) + num('w', 'Width %', tool === 'crop' ? 80 : 28, 1, 100) + num('h', 'Height %', tool === 'crop' ? 80 : 12, 1, 100);
    shell(`<div class="tool-canvas-wrap" style="position:relative;width:fit-content;max-width:100%;margin:auto"><video controls playsinline style="display:block;max-width:100%"></video>${region ? '<div id="box" style="position:absolute;border:2px solid #B21F35;background:#b21f3533;pointer-events:none"></div>' : ''}</div><div class="tool-controls">${fields}</div>${region ? `<p>${tool === 'watermark' ? 'Cover the watermark with the box. The area is blurred, not reconstructed. Only edit videos you have the right to change.' : 'The box shows the area you keep.'}</p>` : ''}<p>Export runs in real time, so keep this tab visible.</p>${buttons}`);
    urls.push(src);
    $('video').src = src;
    const rect = () => {
      const x = Math.min(99, Math.max(0, +val('x'))), y = Math.min(99, Math.max(0, +val('y')));
      return [x, y, Math.min(100 - x, Math.max(1, +val('w'))), Math.min(100 - y, Math.max(1, +val('h')))];
    };
    if (region) {
      const paint = () => { const [x, y, w, h] = rect(); Object.assign($('#box').style, { left: x + '%', top: y + '%', width: w + '%', height: h + '%' }); };
      app.oninput = paint; paint();
    }
    actions({ trim: 'Trim video', crop: 'Crop video', compress: 'Compress video', watermark: 'Blur watermark' }[tool], async () => {
      if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) throw new Error('This browser cannot export video. Use a recent Chrome, Edge or Firefox.');
      const start = tool === 'trim' ? +val('start') : 0, end = tool === 'trim' ? Math.min(+val('end'), D) : D;
      if (!(start >= 0 && end > start)) throw new Error('End time must be later than start time.');
      let sx = 0, sy = 0, sw = W, sh = H;
      if (tool === 'crop') { const [x, y, w, h] = rect(); sx = W * x / 100; sy = H * y / 100; sw = W * w / 100; sh = H * h / 100; }
      const scale = tool === 'compress' ? +val('scale') : 1;
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(2, Math.round(sw * scale / 2) * 2);
      canvas.height = Math.max(2, Math.round(sh * scale / 2) * 2);
      const g = canvas.getContext('2d'), small = document.createElement('canvas');
      const audio = new AudioContext(), v = document.createElement('video');
      let stream, timer, hidden;
      try {
        await audio.resume();
        v.src = src; v.playsInline = true;
        await once(v, 'loadeddata');
        if (start) { v.currentTime = start; await once(v, 'seeked'); }
        const draw = () => {
          g.drawImage(v, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
          if (tool === 'watermark') {
            const [x, y, w, h] = rect();
            const bx = canvas.width * x / 100, by = canvas.height * y / 100, bw = canvas.width * w / 100, bh = canvas.height * h / 100;
            small.width = 8; small.height = Math.max(2, Math.round(8 * bh / bw));
            small.getContext('2d').drawImage(canvas, bx, by, bw, bh, 0, 0, small.width, small.height);
            g.drawImage(small, bx, by, bw, bh);
          }
        };
        draw();
        const out = audio.createMediaStreamDestination();
        audio.createMediaElementSource(v).connect(out);
        stream = canvas.captureStream(30);
        out.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
        const type = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/webm;codecs=vp9,opus', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t));
        const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: tool === 'compress' ? +val('rate') : 5000000 });
        const chunks = [];
        rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
        const stopped = once(rec, 'stop');
        const stop = () => { clearInterval(timer); v.pause(); if (rec.state !== 'inactive') rec.stop(); };
        hidden = () => { if (document.hidden) { chunks.length = 0; hidden.failed = true; stop(); } };
        document.addEventListener('visibilitychange', hidden);
        rec.start(1000);
        await v.play();
        timer = setInterval(() => {
          draw();
          setProgress($('.fc-progress'), (v.currentTime - start) / (end - start) * 100, 'Exporting…');
          if (v.ended || v.currentTime >= end) stop();
        }, 1000 / 30);
        await stopped;
        if (hidden.failed) throw new Error('Export stopped because the tab was hidden. Keep it visible and try again.');
        const blob = new Blob(chunks, { type: type.split(';')[0] });
        result(blob, `${baseName(file.name)}-${tool}.${type.includes('mp4') ? 'mp4' : 'webm'}`, '<video controls playsinline src="SRC" style="max-width:100%"></video>');
        if (tool === 'compress' && blob.size >= file.size) showError('The result is not smaller than the original. Try a lower quality or resolution.');
      } finally {
        clearInterval(timer);
        document.removeEventListener('visibilitychange', hidden);
        stream?.getTracks().forEach((t) => t.stop());
        v.pause(); v.removeAttribute('src'); audio.close();
      }
    }, () => { app.oninput = null; videoStart(); });
  });
}

/* ---------- Video to MP3 ---------- */
function mp3Start() {
  drop(VIDEO, 200, (file) => {
    shell(`<p id="name"></p><div class="tool-controls">${select('kbps', 'Bitrate', [[192, '192 kbps'], [128, '128 kbps'], [320, '320 kbps']])}</div>${buttons}`);
    $('#name').textContent = `${file.name} (${formatBytes(file.size)})`;
    actions('Extract MP3', async () => {
      const { Mp3Encoder } = await cdn('@breezystack/lamejs@1.2.7');
      setProgress($('.fc-progress'), 0, 'Reading audio…');
      const audio = await new OfflineAudioContext(2, 1, 44100).decodeAudioData(await file.arrayBuffer())
        .catch(() => { throw new Error('No readable audio track found in this video.'); });
      const channels = Math.min(2, audio.numberOfChannels);
      const enc = new Mp3Encoder(channels, 44100, +val('kbps'));
      const pcm = (c, i) => Int16Array.from(audio.getChannelData(c).subarray(i, i + 115200), (s) => Math.max(-1, Math.min(1, s)) * 32767);
      const parts = [];
      for (let i = 0; i < audio.length; i += 115200) {
        parts.push(enc.encodeBuffer(pcm(0, i), channels > 1 ? pcm(1, i) : undefined));
        setProgress($('.fc-progress'), i / audio.length * 100, 'Encoding…');
        await new Promise((r) => setTimeout(r));
      }
      parts.push(enc.flush());
      result(new Blob(parts, { type: 'audio/mpeg' }), `${baseName(file.name)}.mp3`, '<audio controls src="SRC"></audio>');
    }, mp3Start);
  });
}

/* ---------- PDF ---------- */
async function loadPdf(PDFDocument, file) {
  try { return await PDFDocument.load(await file.arrayBuffer()); }
  catch { throw new Error(`"${file.name}" is damaged or password protected.`); }
}
const pdfBlob = async (doc) => new Blob([await doc.save()], { type: 'application/pdf' });
async function copy(PDFDocument, target, source, indices) {
  (await target.copyPages(source, indices)).forEach((p) => target.addPage(p));
}

function mergeStart(files = []) {
  drop('application/pdf,.pdf', 100, (added) => {
    const list = [...files, ...added];
    const render = () => {
      mergeStart(list);
      $('#out').insertAdjacentHTML('beforebegin', `<ol id="list"></ol>${buttons}`);
      list.forEach((f, i) => {
        const li = document.createElement('li');
        li.textContent = `${f.name} (${formatBytes(f.size)}) `;
        [['Up', -1], ['Down', 1], ['Remove', 0]].forEach(([t, d]) => {
          const b = Object.assign(document.createElement('button'), { type: 'button', textContent: t, className: 'btn' });
          b.setAttribute('aria-label', `${t} ${f.name}`);
          b.onclick = () => { const [x] = list.splice(i, 1); if (d) list.splice(Math.max(0, i + d), 0, x); render(); };
          li.append(b);
        });
        $('#list').append(li);
      });
      actions('Merge PDFs', async () => {
        if (list.length < 2) throw new Error('Add at least two PDF files.');
        const { PDFDocument } = await cdn('pdf-lib@1.17.1');
        const out = await PDFDocument.create();
        for (const [i, f] of list.entries()) {
          const d = await loadPdf(PDFDocument, f);
          await copy(PDFDocument, out, d, d.getPageIndices());
          setProgress($('.fc-progress'), (i + 1) / list.length * 100, 'Merging…');
        }
        result(await pdfBlob(out), 'merged.pdf');
      }, () => mergeStart());
    };
    render();
  }, true);
}

function splitStart() {
  drop('application/pdf,.pdf', 100, (file) => {
    shell(`<p id="name"></p><div class="tool-controls"><div class="control"><label for="ranges">Pages (each comma-separated range becomes a file)</label><input id="ranges" name="ranges" placeholder="1-3, 4, 5-8. Blank: every page"></div></div>${buttons}`);
    $('#name').textContent = `${file.name} (${formatBytes(file.size)})`;
    actions('Split PDF', async () => {
      const { PDFDocument } = await cdn('pdf-lib@1.17.1');
      const doc = await loadPdf(PDFDocument, file), n = doc.getPageCount();
      const text = val('ranges').trim() || Array.from({ length: n }, (_, i) => i + 1).join(',');
      const ranges = text.split(',').map((part) => {
        const m = part.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/), a = +m?.[1], b = +(m?.[2] ?? a);
        if (!m || a < 1 || b < a || b > n) throw new Error(`Invalid range "${part.trim()}". This PDF has ${n} pages.`);
        return [a, b];
      });
      for (const [i, [a, b]] of ranges.entries()) {
        const out = await PDFDocument.create();
        await copy(PDFDocument, out, doc, Array.from({ length: b - a + 1 }, (_, k) => a - 1 + k));
        result(await pdfBlob(out), `${baseName(file.name)}-${a === b ? a : `${a}-${b}`}.pdf`);
        setProgress($('.fc-progress'), (i + 1) / ranges.length * 100, 'Splitting…');
      }
    }, splitStart);
  });
}

/* ---------- QR ---------- */
function qrStart() {
  shell(`<div class="tool-controls"><div class="control"><label for="text">Link or text</label><input id="text" name="text" placeholder="https://example.com"></div>${select('level', 'Error correction', [['M', 'Medium'], ['Q', 'High'], ['H', 'Highest']])}${num('size', 'Size (px)', 512, 128, 2048)}</div>${buttons}`);
  actions('Create QR code', async () => {
    const text = val('text').trim();
    if (!text) throw new Error('Enter a link or some text first.');
    const qrcode = (await cdn('qrcode-generator@1.4.4')).default;
    qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8'];
    const q = qrcode(0, val('level'));
    q.addData(text);
    try { q.make(); } catch { throw new Error('That text is too long for a QR code.'); }
    const n = q.getModuleCount(), cell = Math.max(1, Math.floor(Math.min(2048, +val('size') || 512) / (n + 8)));
    const c = Object.assign(document.createElement('canvas'), { width: (n + 8) * cell, height: (n + 8) * cell });
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#000';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) g.fillRect((x + 4) * cell, (y + 4) * cell, cell, cell);
    const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
    result(blob, 'qr-code.png', '<img src="SRC" alt="Generated QR code" style="max-width:100%">');
  }, qrStart);
}

({ trim: videoStart, crop: videoStart, compress: videoStart, watermark: videoStart, mp3: mp3Start, merge: () => mergeStart(), split: splitStart, qr: qrStart })[tool]();
