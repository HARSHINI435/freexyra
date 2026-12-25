/* FreeXyra — Image Resizer */

import { MAX_IMAGE_BYTES, IMAGE_TYPES, formatBytes, loadImageFile, canvasToBlob, downloadBlob, baseName, setProgress, setStatus, showError } from '../tool-utils.js';

const els = {
  dropZone: document.getElementById('dropZone'),
  fileInput: document.getElementById('fileInput'),
  editor: document.getElementById('editor'),
  previewImg: document.getElementById('previewImg'),
  dimsLabel: document.getElementById('dimsLabel'),
  w: document.getElementById('presetWidth'),
  h: document.getElementById('presetHeight'),
  lock: document.getElementById('lockRatio'),
  format: document.getElementById('format'),
  quality: document.getElementById('quality'),
  qualityVal: document.getElementById('qualityVal'),
  qualityControl: document.getElementById('qualityControl'),
  btnResize: document.getElementById('btnResize'),
  btnReset: document.getElementById('btnReset'),
  progress: document.getElementById('progress'),
  status: document.getElementById('status'),
  resultCard: document.getElementById('resultCard'),
  resultImg: document.getElementById('resultImg'),
  resultMeta: document.getElementById('resultMeta'),
  btnDownload: document.getElementById('btnDownload'),
};

let source = null;   // HTMLImageElement
let file = null;
let resultBlob = null;
let ratio = 1;
let busy = false;

/* ---------- intake ---------- */
els.dropZone.addEventListener('click', () => els.fileInput.click());
els.dropZone.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); els.fileInput.click(); } });
els.fileInput.addEventListener('change', () => { if (els.fileInput.files[0]) intake(els.fileInput.files[0]); els.fileInput.value = ''; });
els.dropZone.addEventListener('dragover', (e) => { e.preventDefault(); els.dropZone.classList.add('dragging'); });
els.dropZone.addEventListener('dragleave', () => els.dropZone.classList.remove('dragging'));
els.dropZone.addEventListener('drop', (e) => { e.preventDefault(); els.dropZone.classList.remove('dragging'); const f = e.dataTransfer.files[0]; if (f) intake(f); });

async function intake(f) {
  const ext = '.' + (f.name.split('.').pop() || '').toLowerCase();
  if (!IMAGE_TYPES.includes(f.type) && !['.jpg', '.jpeg', '.png', '.webp'].includes(ext)) {
    setStatus(els.status, 'Unsupported file. Use JPG, PNG or WEBP.', 'error');
    return;
  }
  if (f.size > MAX_IMAGE_BYTES) {
    setStatus(els.status, `"${f.name}" is ${formatBytes(f.size)} — the limit is ${formatBytes(MAX_IMAGE_BYTES)}.`, 'error');
    return;
  }
  try {
    const loaded = await loadImageFile(f);
    source = loaded.img;
    file = f;
    ratio = loaded.width / loaded.height;
    els.previewImg.src = loaded.url;
    els.dimsLabel.textContent = `${loaded.width} × ${loaded.height} px · ${formatBytes(f.size)}`;
    els.w.value = loaded.width;
    els.h.value = loaded.height;
    els.editor.hidden = false;
    els.resultCard.hidden = true;
    els.status.hidden = true;
  } catch (err) {
    setStatus(els.status, err.message, 'error');
  }
}

/* ---------- dimension inputs with ratio lock ---------- */
els.w.addEventListener('input', () => {
  if (els.lock.checked && source) {
    const v = Number(els.w.value);
    if (v > 0) els.h.value = Math.max(1, Math.round(v / ratio));
  }
});
els.h.addEventListener('input', () => {
  if (els.lock.checked && source) {
    const v = Number(els.h.value);
    if (v > 0) els.w.value = Math.max(1, Math.round(v * ratio));
  }
});

document.querySelectorAll('.preset-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const w = Number(btn.dataset.w);
    const h = Number(btn.dataset.h);
    els.w.value = w;
    els.h.value = h;
    els.lock.checked = false;
  });
});

/* ---------- format-dependent quality ---------- */
function syncQualityVisibility() {
  els.qualityControl.style.display = els.format.value === 'image/png' ? 'none' : '';
}
els.format.addEventListener('change', syncQualityVisibility);
syncQualityVisibility();
els.quality.addEventListener('input', () => { els.qualityVal.textContent = els.quality.value; });

/* ---------- resize ---------- */
els.btnResize.addEventListener('click', async () => {
  if (busy || !source) return;
  const w = Math.round(Number(els.w.value));
  const h = Math.round(Number(els.h.value));
  if (!Number.isFinite(w) || !Number.isFinite(h) || w < 1 || h < 1 || w > 12000 || h > 12000) {
    setStatus(els.status, 'Enter a size between 1 and 12000 pixels on each side.', 'error');
    return;
  }
  busy = true;
  els.btnResize.disabled = true;
  els.resultCard.hidden = true;
  els.status.hidden = true;
  setProgress(els.progress, 40, 'Resizing…');
  try {
    await new Promise((r) => setTimeout(r, 30));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    if (els.format.value === 'image/jpeg') {
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, w, h);
    }
    ctx.drawImage(source, 0, 0, w, h);
    const mime = els.format.value;
    const blob = await canvasToBlob(canvas, mime, Number(els.quality.value) / 100);
    if (!blob || blob.size === 0) throw new Error('Your browser could not export this size. Try a smaller output or a different format.');
    resultBlob = blob;
    const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
    els.resultImg.src = canvas.toDataURL(mime === 'image/png' ? 'image/png' : 'image/jpeg', 0.85);
    els.resultMeta.innerHTML = `
      <span>${source.naturalWidth} × ${source.naturalHeight} → <strong>${w} × ${h} px</strong></span>
      <span>${formatBytes(file.size)} → <strong>${formatBytes(blob.size)}</strong></span>
      <span>Format: <strong>${ext.toUpperCase()}</strong></span>`;
    els.resultCard.hidden = false;
    setProgress(els.progress, 100, 'Done');
    els.resultCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  } catch (err) {
    setStatus(els.status, err.message || 'Resize failed. Please try again.', 'error');
  } finally {
    busy = false;
    els.btnResize.disabled = false;
    setTimeout(() => { els.progress.hidden = true; }, 800);
  }
});

els.btnDownload.addEventListener('click', () => {
  if (!resultBlob) return;
  const ext = els.format.value === 'image/png' ? 'png' : els.format.value === 'image/webp' ? 'webp' : 'jpg';
  downloadBlob(resultBlob, `${baseName(file.name)}-${els.w.value}x${els.h.value}.${ext}`);
});

els.btnReset.addEventListener('click', () => {
  source = null;
  file = null;
  resultBlob = null;
  els.editor.hidden = true;
  els.resultCard.hidden = true;
  els.dropZone.scrollIntoView({ behavior: 'smooth' });
});
