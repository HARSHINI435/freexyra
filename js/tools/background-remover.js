/* FreeXyra — Background Remover (on-device AI via @imgly/background-removal) */

import { removeBackground } from '@imgly/background-removal';
import { MAX_IMAGE_BYTES, IMAGE_TYPES, formatBytes, loadImageFile, downloadBlob, baseName, setProgress, setStatus } from '../tool-utils.js';

const els = {
  dropZone: document.getElementById('dropZone'),
  fileInput: document.getElementById('fileInput'),
  modelProgress: document.getElementById('modelProgress'),
  status: document.getElementById('status'),
  editor: document.getElementById('editor'),
  beforeImg: document.getElementById('beforeImg'),
  afterImg: document.getElementById('afterImg'),
  resultMeta: document.getElementById('resultMeta'),
  bgMode: document.getElementById('bgMode'),
  colorControl: document.getElementById('colorControl'),
  bgColor: document.getElementById('bgColor'),
  btnDownload: document.getElementById('btnDownload'),
  btnReset: document.getElementById('btnReset'),
};

let file = null;
let cutoutCanvas = null; // RGBA cutout at natural size
let busy = false;

els.dropZone.addEventListener('click', () => els.fileInput.click());
els.dropZone.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); els.fileInput.click(); } });
els.fileInput.addEventListener('change', () => { if (els.fileInput.files[0]) processFile(els.fileInput.files[0]); els.fileInput.value = ''; });
els.dropZone.addEventListener('dragover', (e) => { e.preventDefault(); els.dropZone.classList.add('dragging'); });
els.dropZone.addEventListener('dragleave', () => els.dropZone.classList.remove('dragging'));
els.dropZone.addEventListener('drop', (e) => { e.preventDefault(); els.dropZone.classList.remove('dragging'); const f = e.dataTransfer.files[0]; if (f) processFile(f); });

els.bgMode.addEventListener('change', () => {
  els.colorControl.hidden = els.bgMode.value !== 'color';
  renderComposite();
});
els.bgColor.addEventListener('input', () => { if (els.bgMode.value === 'color') renderComposite(); });

async function processFile(f) {
  if (busy) return;
  const ext = '.' + (f.name.split('.').pop() || '').toLowerCase();
  if (!IMAGE_TYPES.includes(f.type) && !['.jpg', '.jpeg', '.png', '.webp'].includes(ext)) {
    setStatus(els.status, 'Unsupported file. Use JPG, PNG or WEBP.', 'error');
    return;
  }
  if (f.size > MAX_IMAGE_BYTES) {
    setStatus(els.status, `"${f.name}" is ${formatBytes(f.size)} — the limit is ${formatBytes(MAX_IMAGE_BYTES)}.`, 'error');
    return;
  }
  if (f.size === 0) { setStatus(els.status, 'That file is empty.', 'error'); return; }

  busy = true;
  els.status.hidden = true;
  els.editor.hidden = true;
  file = f;

  try {
    const { img, url } = await loadImageFile(f);
    els.beforeImg.src = url;
    setProgress(els.modelProgress, 8, 'Preparing…');

    // progress callback: fetch phase reports 0-1 per file
    const blob = await removeBackground(f, {
      device: 'gpu',
      progress: (key, current, total) => {
        const pct = total ? Math.round((current / total) * 100) : 0;
        if (key.startsWith('fetch')) {
          setProgress(els.modelProgress, 10 + pct * 0.8, `Downloading AI model… ${pct}% (first run only, then cached)`);
        } else {
          setProgress(els.modelProgress, 92, 'Running the model on your image…');
        }
      },
    });

    setProgress(els.modelProgress, 97, 'Building result…');
    const bitmap = await createImageBitmap(blob);
    cutoutCanvas = document.createElement('canvas');
    cutoutCanvas.width = bitmap.width;
    cutoutCanvas.height = bitmap.height;
    cutoutCanvas.getContext('2d').drawImage(bitmap, 0, 0);
    bitmap.close?.();

    els.resultMeta.innerHTML = `
      <span>Model output: <strong>${cutoutCanvas.width} × ${cutoutCanvas.height} px</strong></span>
      <span>Source: <strong>${formatBytes(f.size)}</strong></span>`;
    renderComposite();
    els.editor.hidden = false;
    setProgress(els.modelProgress, 100, 'Done');
    els.editor.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  } catch (err) {
    console.error(err);
    els.modelProgress.hidden = true;
    const msg = err && err.message ? err.message : String(err);
    if (/fetch|network|Failed to fetch/i.test(msg)) {
      setStatus(els.status, 'The AI model could not be downloaded. Check your internet connection and try again — it only needs to download once.', 'error');
    } else if (/gpu|webgpu/i.test(msg)) {
      setStatus(els.status, 'Your browser could not run the model on the graphics processor. A recent Chrome, Edge or Firefox is recommended.', 'error');
    } else {
      setStatus(els.status, 'Background removal failed: ' + msg, 'error');
    }
  } finally {
    busy = false;
    setTimeout(() => { els.modelProgress.hidden = true; }, 900);
  }
}

function renderComposite() {
  if (!cutoutCanvas) return;
  const out = document.createElement('canvas');
  out.width = cutoutCanvas.width;
  out.height = cutoutCanvas.height;
  const ctx = out.getContext('2d');
  if (els.bgMode.value === 'color') {
    ctx.fillStyle = els.bgColor.value;
    ctx.fillRect(0, 0, out.width, out.height);
  }
  ctx.drawImage(cutoutCanvas, 0, 0);
  els.afterImg.src = out.toDataURL('image/png');
}

els.btnDownload.addEventListener('click', async () => {
  if (!cutoutCanvas || !file) return;
  try {
    const out = document.createElement('canvas');
    out.width = cutoutCanvas.width;
    out.height = cutoutCanvas.height;
    const ctx = out.getContext('2d');
    if (els.bgMode.value === 'color') {
      ctx.fillStyle = els.bgColor.value;
      ctx.fillRect(0, 0, out.width, out.height);
    }
    ctx.drawImage(cutoutCanvas, 0, 0);
    const blob = await new Promise((res, rej) => out.toBlob((b) => (b ? res(b) : rej(new Error('Export failed'))), 'image/png'));
    downloadBlob(blob, `${baseName(file.name)}-nobg.png`);
  } catch (err) {
    setStatus(els.status, 'Could not export the image. Please try again.', 'error');
  }
});

els.btnReset.addEventListener('click', () => {
  file = null;
  cutoutCanvas = null;
  els.editor.hidden = true;
  els.status.hidden = true;
  els.dropZone.scrollIntoView({ behavior: 'smooth' });
});
