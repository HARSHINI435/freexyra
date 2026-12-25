/* FreeXyra — Image Compressor */

import { MAX_IMAGE_BYTES, IMAGE_TYPES, formatBytes, loadImageFile, canvasToBlob, downloadBlob, baseName, setProgress, showError } from '../tool-utils.js';

const els = {
  dropZone: document.getElementById('dropZone'),
  fileInput: document.getElementById('fileInput'),
  quality: document.getElementById('quality'),
  qualityVal: document.getElementById('qualityVal'),
  format: document.getElementById('format'),
  btnCompress: document.getElementById('btnCompress'),
  progress: document.getElementById('progress'),
  results: document.getElementById('results'),
  totals: document.getElementById('totals'),
  resultList: document.getElementById('resultList'),
  btnDownloadAll: document.getElementById('btnDownloadAll'),
};

let files = [];

els.quality.addEventListener('input', () => {
  els.qualityVal.textContent = els.quality.value;
});

function intake(list) {
  const arr = [...list];
  for (const f of arr) {
    const ext = '.' + (f.name.split('.').pop() || '').toLowerCase();
    if (!IMAGE_TYPES.includes(f.type) && !['.jpg', '.jpeg', '.png', '.webp'].includes(ext)) {
      showError(`"${f.name}" is not a supported image (use JPG, PNG or WEBP).`);
      return;
    }
    if (f.size > MAX_IMAGE_BYTES) {
      showError(`"${f.name}" is ${formatBytes(f.size)} — the limit is ${formatBytes(MAX_IMAGE_BYTES)}.`);
      return;
    }
    if (f.size === 0) { showError(`"${f.name}" is empty.`); return; }
  }
  files = arr;
  els.results.hidden = true;
  els.btnCompress.querySelector('span')?.remove();
  els.btnCompress.textContent = `Compress ${files.length} image${files.length > 1 ? 's' : ''}`;
}

els.dropZone.addEventListener('click', () => els.fileInput.click());
els.dropZone.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); els.fileInput.click(); } });
els.fileInput.addEventListener('change', () => { if (els.fileInput.files.length) intake(els.fileInput.files); els.fileInput.value = ''; });
els.dropZone.addEventListener('dragover', (e) => { e.preventDefault(); els.dropZone.classList.add('dragging'); });
els.dropZone.addEventListener('dragleave', () => els.dropZone.classList.remove('dragging'));
els.dropZone.addEventListener('drop', (e) => { e.preventDefault(); els.dropZone.classList.remove('dragging'); if (e.dataTransfer.files.length) intake(e.dataTransfer.files); });

const outputExt = () => (els.format.value === 'image/webp' ? 'webp' : 'jpg');

els.btnCompress.addEventListener('click', async () => {
  if (!files.length) { showError('Choose at least one image first.'); return; }
  els.btnCompress.disabled = true;
  els.results.hidden = true;
  els.resultList.innerHTML = '';

  const quality = Number(els.quality.value) / 100;
  const mime = els.format.value;
  let totalOriginal = 0;
  let totalCompressed = 0;
  const outputs = [];

  try {
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      setProgress(els.progress, (i / files.length) * 100, `Compressing ${file.name} (${i + 1} of ${files.length})…`);
      const { img } = await loadImageFile(file);
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      canvas.getContext('2d').drawImage(img, 0, 0);
      let blob = await canvasToBlob(canvas, mime, quality);
      if (mime === 'image/jpeg') {
        // flatten onto white for JPEG (no transparency support)
        const ctx = canvas.getContext('2d');
        ctx.globalCompositeOperation = 'destination-over';
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        blob = await canvasToBlob(canvas, mime, quality);
      }
      totalOriginal += file.size;
      totalCompressed += blob.size;
      outputs.push({ name: `${baseName(file.name)}-compressed.${outputExt()}`, blob });
      addResultRow(file, blob, canvas);
    }
    setProgress(els.progress, 100, 'Done');

    const saved = totalOriginal - totalCompressed;
    const pct = totalOriginal ? Math.round((saved / totalOriginal) * 100) : 0;
    els.totals.innerHTML = `
      <span><strong>${files.length}</strong> image${files.length > 1 ? 's' : ''} processed</span>
      <span>Original: <strong>${formatBytes(totalOriginal)}</strong></span>
      <span>Compressed: <strong>${formatBytes(totalCompressed)}</strong></span>
      <span>Saved: <strong style="color:#1F6B33;">${formatBytes(saved)} (${pct}%)</strong></span>`;
    els.results.hidden = false;
    state.outputs = outputs;
  } catch (err) {
    showError(err.message || 'Compression failed. Please check your files and try again.');
  } finally {
    els.btnCompress.disabled = false;
    setTimeout(() => { els.progress.hidden = true; }, 800);
  }
});

function addResultRow(file, blob, canvas) {
  const row = document.createElement('div');
  row.className = 'result-card';
  const savedPct = file.size ? Math.round(((file.size - blob.size) / file.size) * 100) : 0;
  row.innerHTML = `
    <div style="display:flex;gap:18px;align-items:center;flex-wrap:wrap;">
      <img src="${canvas.toDataURL('image/jpeg', 0.6)}" alt="Compressed preview of ${file.name}" style="width:84px;height:84px;object-fit:cover;border-radius:12px;border:1px solid var(--border);" />
      <div style="flex:1;min-width:200px;">
        <strong style="display:block;margin-bottom:4px;">${file.name}</strong>
        <span style="font-size:13.5px;color:var(--ink-soft);">
          ${formatBytes(file.size)} → ${formatBytes(blob.size)}
          <strong style="color:${savedPct >= 0 ? '#1F6B33' : '#A5271D'};">
            (${savedPct >= 0 ? '−' : '+'}${Math.abs(savedPct)}%)
          </strong>
        </span>
      </div>
      <button class="btn btn-ghost btn-sm">Download</button>
    </div>`;
  row.querySelector('button').addEventListener('click', () => {
    const ext = outputExt();
    downloadBlob(blob, `${baseName(file.name)}-compressed.${ext}`);
  });
  els.resultList.append(row);
}

const state = { outputs: [] };
els.btnDownloadAll.addEventListener('click', () => {
  for (const o of state.outputs) downloadBlob(o.blob, o.name);
});
