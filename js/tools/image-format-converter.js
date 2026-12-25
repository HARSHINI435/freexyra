/* FreeXyra — Image Format Converter */

import { MAX_IMAGE_BYTES, IMAGE_TYPES, formatBytes, loadImageFile, canvasToBlob, downloadBlob, baseName, setProgress, setStatus } from '../tool-utils.js';

const els = {
  dropZone: document.getElementById('dropZone'),
  fileInput: document.getElementById('fileInput'),
  editor: document.getElementById('editor'),
  previewImg: document.getElementById('previewImg'),
  origLabel: document.getElementById('origLabel'),
  targetFormat: document.getElementById('targetFormat'),
  quality: document.getElementById('quality'),
  qualityVal: document.getElementById('qualityVal'),
  qualityControl: document.getElementById('qualityControl'),
  btnConvert: document.getElementById('btnConvert'),
  btnReset: document.getElementById('btnReset'),
  progress: document.getElementById('progress'),
  status: document.getElementById('status'),
  resultCard: document.getElementById('resultCard'),
  resultMeta: document.getElementById('resultMeta'),
  beforeImg: document.getElementById('beforeImg'),
  afterImg: document.getElementById('afterImg'),
  btnDownload: document.getElementById('btnDownload'),
};

let source = null;
let file = null;
let resultBlob = null;
let busy = false;

const EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };
const LABEL = { 'image/png': 'PNG', 'image/jpeg': 'JPG', 'image/webp': 'WEBP' };

els.dropZone.addEventListener('click', () => els.fileInput.click());
els.dropZone.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); els.fileInput.click(); } });
els.fileInput.addEventListener('change', () => { if (els.fileInput.files[0]) intake(els.fileInput.files[0]); els.fileInput.value = ''; });
els.dropZone.addEventListener('dragover', (e) => { e.preventDefault(); els.dropZone.classList.add('dragging'); });
els.dropZone.addEventListener('dragleave', () => els.dropZone.classList.remove('dragging'));
els.dropZone.addEventListener('drop', (e) => { e.preventDefault(); els.dropZone.classList.remove('dragging'); const f = e.dataTransfer.files[0]; if (f) intake(f); });

async function intake(f) {
  const ext = '.' + (f.name.split('.').pop() || '').toLowerCase();
  if (!IMAGE_TYPES.includes(f.type) && !['.jpg', '.jpeg', '.png', '.webp'].includes(ext)) {
    setStatus(els.status, 'Unsupported file. Use PNG, JPG, JPEG or WEBP.', 'error');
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
    els.previewImg.src = loaded.url;
    els.beforeImg.src = loaded.url;
    els.origLabel.textContent = `${loaded.width} × ${loaded.height} px · ${formatBytes(f.size)} · ${f.type.replace('image/', '').toUpperCase()}`;
    els.editor.hidden = false;
    els.resultCard.hidden = true;
    els.status.hidden = true;
    syncQualityVisibility();
  } catch (err) {
    setStatus(els.status, err.message, 'error');
  }
}

function syncQualityVisibility() {
  els.qualityControl.style.display = els.targetFormat.value === 'image/png' ? 'none' : '';
}
els.targetFormat.addEventListener('change', syncQualityVisibility);
els.quality.addEventListener('input', () => { els.qualityVal.textContent = els.quality.value; });

els.btnConvert.addEventListener('click', async () => {
  if (busy || !source) return;
  busy = true;
  els.btnConvert.disabled = true;
  els.resultCard.hidden = true;
  els.status.hidden = true;
  setProgress(els.progress, 40, 'Converting…');
  try {
    await new Promise((r) => setTimeout(r, 30));
    const mime = els.targetFormat.value;
    const canvas = document.createElement('canvas');
    canvas.width = source.naturalWidth;
    canvas.height = source.naturalHeight;
    const ctx = canvas.getContext('2d');
    if (mime === 'image/jpeg') {
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(source, 0, 0);
    const blob = await canvasToBlob(canvas, mime, Number(els.quality.value) / 100);
    if (!blob || blob.size === 0) throw new Error('Your browser could not encode this format. Try another one.');
    resultBlob = blob;
    els.afterImg.src = canvas.toDataURL(mime === 'image/jpeg' ? 'image/jpeg' : 'image/png');
    els.resultMeta.innerHTML = `
      <span>${LABEL[file.type] || file.type} → <strong>${LABEL[mime]}</strong></span>
      <span>${formatBytes(file.size)} → <strong>${formatBytes(blob.size)}</strong></span>
      ${mime === 'image/jpeg' ? '<span>Transparency flattened to white</span>' : '<span>Transparency preserved</span>'}`;
    els.resultCard.hidden = false;
    setProgress(els.progress, 100, 'Done');
    els.resultCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  } catch (err) {
    setStatus(els.status, err.message || 'Conversion failed. Please try again.', 'error');
  } finally {
    busy = false;
    els.btnConvert.disabled = false;
    setTimeout(() => { els.progress.hidden = true; }, 800);
  }
});

els.btnDownload.addEventListener('click', () => {
  if (!resultBlob || !file) return;
  const mime = els.targetFormat.value;
  downloadBlob(resultBlob, `${baseName(file.name)}.${EXT[mime]}`);
});

els.btnReset.addEventListener('click', () => {
  source = null;
  file = null;
  resultBlob = null;
  els.editor.hidden = true;
  els.resultCard.hidden = true;
  els.dropZone.scrollIntoView({ behavior: 'smooth' });
});
