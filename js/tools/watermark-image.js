/* FreeXyra — Image Watermark Remover */

import { loadOpenCV } from '../opencv-loader.js';
import { InpaintEngine } from '../inpaint.js';
import { MAX_IMAGE_BYTES, IMAGE_TYPES, formatBytes, loadImageFile, canvasToBlob, downloadBlob, baseName, showError, setStatus, setProgress } from '../tool-utils.js';

const els = {
  uploadPanel: document.getElementById('uploadPanel'),
  editorPanel: document.getElementById('editorPanel'),
  resultPanel: document.getElementById('resultPanel'),
  dropZone: document.getElementById('dropZone'),
  fileInput: document.getElementById('fileInput'),
  uploadStatus: document.getElementById('uploadStatus'),
  canvasWrap: document.getElementById('canvasWrap'),
  canvasStack: document.getElementById('canvasStack'),
  baseCanvas: document.getElementById('baseCanvas'),
  maskOverlay: document.getElementById('maskOverlay'),
  rectDrag: document.getElementById('rectDrag'),
  brushSize: document.getElementById('brushSize'),
  brushSizeVal: document.getElementById('brushSizeVal'),
  brushSizeWrap: document.getElementById('brushSizeWrap'),
  zoomLevel: document.getElementById('zoomLevel'),
  zoomIn: document.getElementById('zoomIn'),
  zoomOut: document.getElementById('zoomOut'),
  zoomFit: document.getElementById('zoomFit'),
  btnUndo: document.getElementById('btnUndo'),
  btnRedo: document.getElementById('btnRedo'),
  btnClearSel: document.getElementById('btnClearSel'),
  btnReset: document.getElementById('btnReset'),
  btnRemove: document.getElementById('btnRemove'),
  inpaintMethod: document.getElementById('inpaintMethod'),
  inpaintProgress: document.getElementById('inpaintProgress'),
  processStatus: document.getElementById('processStatus'),
  beforeImg: document.getElementById('beforeImg'),
  afterImg: document.getElementById('afterImg'),
  btnDownloadPng: document.getElementById('btnDownloadPng'),
  btnDownloadJpg: document.getElementById('btnDownloadJpg'),
  btnBackToEdit: document.getElementById('btnBackToEdit'),
  editorHint: document.getElementById('editorHint'),
};

// Button icons
document.getElementById('btnUndo').innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/></svg>';
document.getElementById('btnRedo').innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m15 14 5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/></svg>';

// Selection colour picker (display only: it never changes the saved image)
els.brushSizeWrap.insertAdjacentHTML('afterend', '<div class="brush-size" role="group" aria-label="Selection colour">Colour ' +
  ['#b21f35', '#00c853', '#2979ff', '#ffea00', '#d500f9'].map((c) => `<button type="button" class="swatch" data-color="${c}" aria-label="Colour ${c}" style="width:24px;height:24px;border-radius:50%;border:2px solid #fff;background:${c};cursor:pointer"></button>`).join('') +
  '<input type="color" id="customColor" value="#b21f35" aria-label="Custom colour"></div>');
function setColor(color) {
  state.color = color;
  document.getElementById('customColor').value = color;
  els.rectDrag.style.borderColor = color;
  els.rectDrag.style.background = `${color}55`;
  document.querySelectorAll('.swatch').forEach((b) => { b.style.outline = b.dataset.color === color ? '2px solid #222' : 'none'; });
}

const state = {
  color: '#b21f35',
  file: null,
  fileName: 'image',
  engine: null,
  scale: 1,          // screen px per image px
  fitScale: 1,
  tool: 'brush',
  drawing: false,
  currentStroke: null,
  rectStart: null,
  history: [],       // stack of { type:'stroke', points, radius } | { type:'rect', x,y,w,h }
  future: [],
  resultBlob: null,
  busy: false,
};

document.querySelectorAll('.swatch').forEach((b) => b.addEventListener('click', () => setColor(b.dataset.color)));
document.getElementById('customColor').addEventListener('input', (e) => setColor(e.target.value));
setColor(state.color);

/* ---------- File intake ---------- */
els.fileInput.accept = IMAGE_TYPES.join(',') + ',.jpg,.jpeg,.png,.webp';
els.dropZone.addEventListener('click', () => els.fileInput.click());
els.dropZone.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); els.fileInput.click(); }
});
els.fileInput.addEventListener('change', () => {
  if (els.fileInput.files[0]) intake(els.fileInput.files[0]);
  els.fileInput.value = '';
});
els.dropZone.addEventListener('dragover', (e) => { e.preventDefault(); els.dropZone.classList.add('dragging'); });
els.dropZone.addEventListener('dragleave', () => els.dropZone.classList.remove('dragging'));
els.dropZone.addEventListener('drop', (e) => {
  e.preventDefault();
  els.dropZone.classList.remove('dragging');
  const file = e.dataTransfer.files[0];
  if (file) intake(file);
});

function intake(file) {
  const okTypes = ['image/jpeg', 'image/png', 'image/webp'];
  const ext = '.' + (file.name.split('.').pop() || '').toLowerCase();
  if (!okTypes.includes(file.type) && !['.jpg', '.jpeg', '.png', '.webp'].includes(ext)) {
    setStatus(els.uploadStatus, 'Unsupported file. Please use JPG, JPEG, PNG or WEBP.', 'error');
    return;
  }
  if (file.size > MAX_IMAGE_BYTES) {
    setStatus(els.uploadStatus, `"${file.name}" is ${formatBytes(file.size)} — the limit is ${formatBytes(MAX_IMAGE_BYTES)}.`, 'error');
    return;
  }
  if (file.size === 0) {
    setStatus(els.uploadStatus, 'That file is empty.', 'error');
    return;
  }

  loadImageFile(file).then(({ img }) => {
    if (img.naturalWidth < 8 || img.naturalHeight < 8) {
      setStatus(els.uploadStatus, 'This image is too small to edit.', 'error');
      return;
    }
    state.file = file;
    state.fileName = baseName(file.name);
    initEditor(img);
    setStatus(els.uploadStatus, '', '');
    els.uploadStatus.hidden = true;
  }).catch((err) => {
    setStatus(els.uploadStatus, err.message, 'error');
  });
}

/* ---------- Editor init ---------- */
function initEditor(img) {
  const base = els.baseCanvas;
  base.width = img.naturalWidth;
  base.height = img.naturalHeight;
  base.getContext('2d').drawImage(img, 0, 0);

  state.engine = new InpaintEngine(base);
  state.history = [];
  state.future = [];
  state.scale = 1;
  state.busy = false;

  els.editorPanel.hidden = false;
  els.resultPanel.hidden = true;
  els.processStatus.hidden = true;
  els.inpaintProgress.hidden = true;
  els.btnRemove.disabled = false;
  overlaySize();
  updateHistoryButtons();
  fitToScreen();
}

function fitToScreen() {
  const wrapW = els.canvasWrap.clientWidth - 2;
  const wrapH = Math.min(560, window.innerHeight * 0.62);
  const w = els.baseCanvas.width;
  const h = els.baseCanvas.height;
  state.fitScale = Math.min(1, wrapW / w, wrapH / h);
  setZoom(state.fitScale);
}

function setZoom(scale) {
  state.scale = Math.min(8, Math.max(0.05, scale));
  const w = Math.round(els.baseCanvas.width * state.scale);
  els.canvasStack.style.width = `${w}px`;
  els.canvasStack.style.height = `${Math.round(els.baseCanvas.height * state.scale)}px`;
  els.zoomLevel.textContent = `${Math.round(state.scale * 100)}%`;
}

/* convert pointer event to image coordinates */
function toImageCoords(e) {
  const rect = els.baseCanvas.getBoundingClientRect();
  return {
    x: (e.clientX - rect.left) / state.scale,
    y: (e.clientY - rect.top) / state.scale,
  };
}

/* ---------- Tool selection ---------- */
document.getElementById('toolBrush').addEventListener('click', () => setTool('brush'));
document.getElementById('toolRect').addEventListener('click', () => setTool('rect'));

function setTool(tool) {
  state.tool = tool;
  document.getElementById('toolBrush').classList.toggle('active', tool === 'brush');
  document.getElementById('toolRect').classList.toggle('active', tool === 'rect');
  els.brushSizeWrap.style.visibility = tool === 'brush' ? 'visible' : 'hidden';
  els.canvasStack.style.cursor = tool === 'brush' ? 'crosshair' : 'cell';
  els.editorHint.textContent = tool === 'brush'
    ? 'Paint over the watermark with the brush. Adjust the size slider for fine work.'
    : 'Drag a rectangle around the watermark to select it.';
}

els.brushSize.addEventListener('input', () => {
  els.brushSizeVal.textContent = els.brushSize.value;
});

/* ---------- Zoom controls ---------- */
els.zoomIn.addEventListener('click', () => setZoom(state.scale * 1.25));
els.zoomOut.addEventListener('click', () => setZoom(state.scale / 1.25));
els.zoomFit.addEventListener('click', fitToScreen);

/* ---------- Pointer events on the stack ---------- */
const overlay = els.maskOverlay;
const overlayCtx = overlay.getContext('2d');

function overlaySize() {
  overlay.width = els.baseCanvas.width;
  overlay.height = els.baseCanvas.height;
}
function redrawOverlay() {
  overlayCtx.clearRect(0, 0, overlay.width, overlay.height);
  overlayCtx.fillStyle = 'rgba(178, 31, 53, 0.5)';
  overlayCtx.strokeStyle = 'rgba(178, 31, 53, 0.85)';
  for (const item of state.history) {
    overlayCtx.fillStyle = overlayCtx.strokeStyle = `${item.color}80`;
    if (item.type === 'stroke') {
      overlayCtx.lineCap = 'round';
      overlayCtx.lineJoin = 'round';
      overlayCtx.lineWidth = item.radius * 2;
      overlayCtx.beginPath();
      if (item.points.length === 1) {
        overlayCtx.arc(item.points[0].x, item.points[0].y, item.radius, 0, Math.PI * 2);
        overlayCtx.fill();
      } else {
        overlayCtx.moveTo(item.points[0].x, item.points[0].y);
        for (let i = 1; i < item.points.length; i++) overlayCtx.lineTo(item.points[i].x, item.points[i].y);
        overlayCtx.stroke();
      }
    } else {
      overlayCtx.fillRect(item.x, item.y, item.w, item.h);
    }
  }
  if (state.currentStroke) drawLiveStroke();
}

function drawLiveStroke() {
  const item = state.currentStroke;
  overlayCtx.lineCap = 'round';
  overlayCtx.lineJoin = 'round';
  overlayCtx.fillStyle = overlayCtx.strokeStyle = `${item.color}80`;
  overlayCtx.lineWidth = item.radius * 2;
  overlayCtx.beginPath();
  if (item.points.length === 1) {
    overlayCtx.arc(item.points[0].x, item.points[0].y, item.radius, 0, Math.PI * 2);
    overlayCtx.fill();
  } else {
    overlayCtx.moveTo(item.points[0].x, item.points[0].y);
    for (let i = 1; i < item.points.length; i++) overlayCtx.lineTo(item.points[i].x, item.points[i].y);
    overlayCtx.stroke();
  }
}

els.canvasStack.addEventListener('pointerdown', (e) => {
  if (state.busy || !state.engine) return;
  e.preventDefault();
  els.canvasStack.setPointerCapture(e.pointerId);
  const p = toImageCoords(e);
  if (state.tool === 'brush') {
    state.drawing = true;
    state.currentStroke = { type: 'stroke', points: [p], color: state.color, radius: Number(els.brushSize.value) / 2 };
  } else {
    state.rectStart = p;
    els.rectDrag.hidden = false;
    els.rectDrag.style.left = `${p.x * state.scale}px`;
    els.rectDrag.style.top = `${p.y * state.scale}px`;
    els.rectDrag.style.width = '0px';
    els.rectDrag.style.height = '0px';
  }
});

els.canvasStack.addEventListener('pointermove', (e) => {
  if (state.busy) return;
  if (state.drawing && state.currentStroke) {
    state.currentStroke.points.push(toImageCoords(e));
    redrawOverlay();
  } else if (state.rectStart) {
    const p = toImageCoords(e);
    const x = Math.min(state.rectStart.x, p.x);
    const y = Math.min(state.rectStart.y, p.y);
    const w = Math.abs(p.x - state.rectStart.x);
    const h = Math.abs(p.y - state.rectStart.y);
    els.rectDrag.style.left = `${x * state.scale}px`;
    els.rectDrag.style.top = `${y * state.scale}px`;
    els.rectDrag.style.width = `${w * state.scale}px`;
    els.rectDrag.style.height = `${h * state.scale}px`;
  }
});

function endStroke(e) {
  if (state.busy) return;
  if (state.drawing && state.currentStroke) {
    state.history.push(state.currentStroke);
    state.currentStroke = null;
    state.drawing = false;
    state.future = [];
    commitHistory();
  } else if (state.rectStart) {
    const p = toImageCoords(e);
    const x = Math.min(state.rectStart.x, p.x);
    const y = Math.min(state.rectStart.y, p.y);
    const w = Math.abs(p.x - state.rectStart.x);
    const h = Math.abs(p.y - state.rectStart.y);
    state.rectStart = null;
    els.rectDrag.hidden = true;
    if (w > 2 && h > 2) {
      state.history.push({ type: 'rect', x, y, w, h, color: state.color });
      state.future = [];
      commitHistory();
    }
  }
  updateHistoryButtons();
}
els.canvasStack.addEventListener('pointerup', endStroke);
els.canvasStack.addEventListener('pointercancel', endStroke);

function commitHistory() {
  if (!state.engine) return;
  state.engine.clearMask();
  for (const item of state.history) {
    if (item.type === 'stroke') state.engine.addStroke(item.points, item.radius);
    else state.engine.addRect(item.x, item.y, item.w, item.h);
  }
  redrawOverlay();
}

/* ---------- Undo / redo / clear / reset ---------- */
els.btnUndo.addEventListener('click', () => {
  if (!state.history.length || state.busy) return;
  state.future.push(state.history.pop());
  commitHistory();
  updateHistoryButtons();
});
els.btnRedo.addEventListener('click', () => {
  if (!state.future.length || state.busy) return;
  state.history.push(state.future.pop());
  commitHistory();
  updateHistoryButtons();
});
els.btnClearSel.addEventListener('click', () => {
  if (state.busy) return;
  state.history = [];
  state.future = [];
  commitHistory();
  updateHistoryButtons();
});
els.btnReset.addEventListener('click', () => {
  state.engine = null;
  state.history = [];
  state.future = [];
  state.resultBlob = null;
  els.editorPanel.hidden = true;
  els.resultPanel.hidden = true;
  els.uploadPanel.scrollIntoView({ behavior: 'smooth' });
});

function updateHistoryButtons() {
  els.btnUndo.disabled = !state.history.length;
  els.btnRedo.disabled = !state.future.length;
}

/* ---------- Run inpainting ---------- */
els.btnRemove.addEventListener('click', async () => {
  if (state.busy) return;
  if (!state.history.length) {
    setStatus(els.processStatus, 'Select the watermark first — paint over it or drag a box around it.', 'error');
    return;
  }
  state.busy = true;
  els.btnRemove.disabled = true;
  els.processStatus.hidden = true;
  setProgress(els.inpaintProgress, 5, 'Starting the inpainting engine…');

  try {
    const cv = await loadOpenCV((p) => setProgress(els.inpaintProgress, p, 'Loading the inpainting engine… (first run downloads ~8 MB, then it is cached)'));
    setProgress(els.inpaintProgress, 20, 'Reconstructing the background…');
    await new Promise((r) => setTimeout(r, 30)); // let the UI paint

    const radius = state.tool === 'brush'
      ? Math.max(3, Math.round(Number(els.brushSize.value) / 4))
      : 4;
    const result = await state.engine.run(cv, {
      radius,
      method: els.inpaintMethod.value,
      onProgress: (p, label) => setProgress(els.inpaintProgress, p, label),
    });

    // results
    els.beforeImg.src = els.baseCanvas.toDataURL('image/png');
    els.afterImg.src = result.toDataURL('image/png');
    const blob = await canvasToBlob(result, 'image/png');
    state.resultBlob = blob;
    els.resultPanel.hidden = false;
    els.inpaintProgress.hidden = true;
    els.resultPanel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  } catch (err) {
    els.inpaintProgress.hidden = true;
    setStatus(els.processStatus, err.message || 'Processing failed. Please try again.', 'error');
  } finally {
    state.busy = false;
    els.btnRemove.disabled = false;
  }
});

/* ---------- Downloads ---------- */
els.btnDownloadPng.addEventListener('click', () => {
  if (state.resultBlob) downloadBlob(state.resultBlob, `${state.fileName}-nowatermark.png`);
});
els.btnDownloadJpg.addEventListener('click', async () => {
  try {
    const img = new Image();
    img.src = els.afterImg.src;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0);
    const blob = await canvasToBlob(c, 'image/jpeg', 0.92);
    downloadBlob(blob, `${state.fileName}-nowatermark.jpg`);
  } catch {
    showError('Could not export as JPG. Try the PNG download instead.');
  }
});
els.btnBackToEdit.addEventListener('click', () => {
  els.resultPanel.hidden = true;
  els.editorPanel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
});
