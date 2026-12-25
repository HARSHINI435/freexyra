/* FreeXyra — Image Cropper */

import { MAX_IMAGE_BYTES, IMAGE_TYPES, formatBytes, loadImageFile, canvasToBlob, downloadBlob, baseName, setProgress, setStatus } from '../tool-utils.js';

const els = {
  dropZone: document.getElementById('dropZone'),
  fileInput: document.getElementById('fileInput'),
  editor: document.getElementById('editor'),
  stage: document.getElementById('cropStage'),
  img: document.getElementById('cropImg'),
  frame: document.getElementById('cropFrame'),
  zoom: document.getElementById('zoom'),
  zoomVal: document.getElementById('zoomVal'),
  btnCrop: document.getElementById('btnCrop'),
  btnReset: document.getElementById('btnReset'),
  progress: document.getElementById('progress'),
  status: document.getElementById('status'),
  resultCard: document.getElementById('resultCard'),
  resultImg: document.getElementById('resultImg'),
  resultMeta: document.getElementById('resultMeta'),
  btnDownloadPng: document.getElementById('btnDownloadPng'),
  btnDownloadJpg: document.getElementById('btnDownloadJpg'),
};

const state = {
  file: null,
  natural: { w: 0, h: 0 },
  ratio: null,          // null = free
  zoom: 1,
  offset: { x: 0, y: 0 },
  frame: { x: 0, y: 0, w: 0, h: 0 }, // in stage px
  busy: false,
  resultBlob: null,
};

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
    state.file = f;
    state.natural = { w: loaded.width, h: loaded.height };
    els.img.src = loaded.url;
    els.editor.hidden = false;
    els.resultCard.hidden = true;
    els.status.hidden = true;
    // wait for layout
    await new Promise((r) => requestAnimationFrame(r));
    state.zoom = 1;
    state.offset = { x: 0, y: 0 };
    els.zoom.value = 100;
    els.zoomVal.textContent = '100';
    applyZoom();
    initFrame();
  } catch (err) {
    setStatus(els.status, err.message, 'error');
  }
}

/* ---------- zoom & pan ---------- */
function applyZoom() {
  els.img.style.transform = `translate(${state.offset.x}px, ${state.offset.y}px) scale(${state.zoom})`;
}
els.zoom.addEventListener('input', () => {
  state.zoom = Number(els.zoom.value) / 100;
  els.zoomVal.textContent = els.zoom.value;
  applyZoom();
  clampFrame();
});

/* wheel zoom on stage */
els.stage.addEventListener('wheel', (e) => {
  e.preventDefault();
  const next = Math.min(300, Math.max(20, Number(els.zoom.value) + (e.deltaY < 0 ? 8 : -8)));
  els.zoom.value = next;
  state.zoom = next / 100;
  els.zoomVal.textContent = next;
  applyZoom();
  clampFrame();
}, { passive: false });

/* pan image by dragging inside frame */
let panning = null;
els.stage.addEventListener('pointerdown', (e) => {
  if (e.target.closest('.crop-frame') && !e.target.closest('.handle')) {
    panning = { sx: e.clientX, sy: e.clientY, ox: state.offset.x, oy: state.offset.y };
    els.stage.setPointerCapture(e.pointerId);
  }
});
els.stage.addEventListener('pointermove', (e) => {
  if (!panning) return;
  state.offset.x = panning.ox + (e.clientX - panning.sx);
  state.offset.y = panning.oy + (e.clientY - panning.sy);
  applyZoom();
});

/* ---------- crop frame dragging & resizing ---------- */
let frameDrag = null;
els.frame.addEventListener('pointerdown', (e) => {
  const handle = e.target.closest('.handle');
  const rect = els.stage.getBoundingClientRect();
  if (handle) {
    frameDrag = { mode: 'resize', which: handle.dataset.h, sx: e.clientX, sy: e.clientY, start: { ...state.frame } };
  } else {
    frameDrag = { mode: 'move', sx: e.clientX, sy: e.clientY, start: { ...state.frame } };
  }
  els.frame.setPointerCapture(e.pointerId);
  e.preventDefault();
});
els.frame.addEventListener('pointermove', (e) => {
  if (!frameDrag) return;
  const dx = e.clientX - frameDrag.sx;
  const dy = e.clientY - frameDrag.sy;
  const f = frameDrag.start;
  const stageRect = els.stage.getBoundingClientRect();
  if (frameDrag.mode === 'move') {
    let nx = f.x + dx;
    let ny = f.y + dy;
    nx = Math.max(0, Math.min(nx, stageRect.width - f.w));
    ny = Math.max(0, Math.min(ny, stageRect.height - f.h));
    state.frame = { ...f, x: nx, y: ny };
  } else {
    resizeFrame(frameDrag.which, dx, dy, f);
  }
  renderFrame();
});
els.frame.addEventListener('pointerup', () => { frameDrag = null; });
els.frame.addEventListener('pointercancel', () => { frameDrag = null; });

function resizeFrame(which, dx, dy, f) {
  let { x, y, w, h } = f;
  const min = 40;
  const stageRect = els.stage.getBoundingClientRect();
  if (which.includes('e')) w = f.w + dx;
  if (which.includes('s')) h = f.h + dy;
  if (which.includes('w')) { w = f.w - dx; x = f.x + dx; }
  if (which.includes('n')) { h = f.h - dy; y = f.y + dy; }
  if (w < min || h < min) return;
  if (state.ratio) {
    // keep ratio: adjust h from w
    if (which === 'ne' || which === 'sw') h = w / state.ratio;
    else h = w / state.ratio;
    if (which.includes('n')) y = f.y + (f.h - h);
    if (h < min) return;
  }
  if (x < 0 || y < 0 || x + w > stageRect.width || y + h > stageRect.height) return;
  state.frame = { x, y, w, h };
}

function initFrame() {
  const stageRect = els.stage.getBoundingClientRect();
  const size = Math.min(stageRect.width, stageRect.height) * 0.7;
  const w = state.ratio ? Math.min(stageRect.width * 0.8, size * Math.sqrt(state.ratio)) : stageRect.width * 0.7;
  const h = state.ratio ? w / state.ratio : stageRect.height * 0.7;
  state.frame = {
    x: (stageRect.width - w) / 2,
    y: (stageRect.height - h) / 2,
    w, h,
  };
  renderFrame();
}

function clampFrame() {
  const stageRect = els.stage.getBoundingClientRect();
  const f = state.frame;
  const w = Math.min(f.w, stageRect.width);
  const h = Math.min(f.h, stageRect.height);
  state.frame = {
    w, h,
    x: Math.max(0, Math.min(f.x, stageRect.width - w)),
    y: Math.max(0, Math.min(f.y, stageRect.height - h)),
  };
  renderFrame();
}

function renderFrame() {
  const f = state.frame;
  els.frame.style.left = `${f.x}px`;
  els.frame.style.top = `${f.y}px`;
  els.frame.style.width = `${f.w}px`;
  els.frame.style.height = `${f.h}px`;
}

/* ---------- ratio presets ---------- */
document.querySelectorAll('.preset-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.preset-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    const r = btn.dataset.ratio;
    state.ratio = r === 'free' ? null : Number(r);
    initFrame();
  });
});

/* ---------- crop ---------- */
els.btnCrop.addEventListener('click', async () => {
  if (state.busy) return;
  state.busy = true;
  els.btnCrop.disabled = true;
  els.resultCard.hidden = true;
  els.status.hidden = true;
  setProgress(els.progress, 40, 'Cropping…');
  try {
    await new Promise((r) => setTimeout(r, 30));
    // map stage px → natural px, accounting for zoom & pan
    const stageRect = els.stage.getBoundingClientRect();
    const imgRect = els.img.getBoundingClientRect();
    const displayedW = imgRect.width;   // includes zoom scale
    const displayedH = imgRect.height;
    const scaleX = state.natural.w / displayedW;
    const scaleY = state.natural.h / displayedH;
    const f = state.frame;
    const sx = (f.x - (imgRect.left - stageRect.left)) * scaleX;
    const sy = (f.y - (imgRect.top - stageRect.top)) * scaleY;
    const sw = f.w * scaleX;
    const sh = f.h * scaleY;

    if (sw < 4 || sh < 4 || sx < -0.5 || sy < -0.5 || sx + sw > state.natural.w + 1 || sy + sh > state.natural.h + 1) {
      throw new Error('The crop area falls outside the image. Zoom out or drag the image so the frame sits over it.');
    }

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(sw);
    canvas.height = Math.round(sh);
    const ctx = canvas.getContext('2d');
    ctx.drawImage(els.img, Math.round(sx), Math.round(sy), Math.round(sw), Math.round(sh), 0, 0, canvas.width, canvas.height);

    const blob = await canvasToBlob(canvas, 'image/png');
    state.resultBlob = blob;
    els.resultImg.src = canvas.toDataURL('image/png');
    els.resultMeta.innerHTML = `
      <span>Crop: <strong>${canvas.width} × ${canvas.height} px</strong></span>
      <span>From: <strong>${state.natural.w} × ${state.natural.h}</strong></span>`;
    els.resultCard.hidden = false;
    setProgress(els.progress, 100, 'Done');
    els.resultCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  } catch (err) {
    setStatus(els.status, err.message || 'Crop failed. Please try again.', 'error');
  } finally {
    state.busy = false;
    els.btnCrop.disabled = false;
    setTimeout(() => { els.progress.hidden = true; }, 800);
  }
});

els.btnDownloadPng.addEventListener('click', () => {
  if (state.resultBlob) downloadBlob(state.resultBlob, `${baseName(state.file.name)}-cropped.png`);
});
els.btnDownloadJpg.addEventListener('click', async () => {
  try {
    const img = new Image();
    img.src = els.resultImg.src;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0);
    const blob = await canvasToBlob(c, 'image/jpeg', 0.92);
    downloadBlob(blob, `${baseName(state.file.name)}-cropped.jpg`);
  } catch {
    setStatus(els.status, 'Could not export as JPG. Try PNG instead.', 'error');
  }
});

els.btnReset.addEventListener('click', () => {
  state.file = null;
  state.resultBlob = null;
  els.editor.hidden = true;
  els.resultCard.hidden = true;
  els.dropZone.scrollIntoView({ behavior: 'smooth' });
});
