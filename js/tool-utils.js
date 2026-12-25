/* FreeXyra — shared tool utilities: file handling, validation, UI helpers, downloads */

export const MAX_IMAGE_BYTES = 25 * 1024 * 1024; // 25 MB
export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export function formatBytes(bytes) {
  if (!Number.isFinite(bytes)) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function showError(msg) {
  document.dispatchEvent(new CustomEvent('fc:error', { detail: msg }));
}

export function showInfo(msg) {
  document.dispatchEvent(new CustomEvent('fc:info', { detail: msg }));
}

/* ---------- Toasts ---------- */
function ensureToastHost() {
  let host = document.getElementById('fc-toasts');
  if (!host) {
    host = document.createElement('div');
    host.id = 'fc-toasts';
    host.className = 'fc-toasts';
    host.setAttribute('role', 'status');
    document.body.append(host);
  }
  return host;
}

document.addEventListener('fc:error', (e) => toast(e.detail, 'error'));
document.addEventListener('fc:info', (e) => toast(e.detail, 'info'));

function toast(msg, kind) {
  const host = ensureToastHost();
  const el = document.createElement('div');
  el.className = `fc-toast fc-toast-${kind}`;
  el.textContent = msg;
  host.append(el);
  requestAnimationFrame(() => el.classList.add('show'));
  setTimeout(() => {
    el.classList.remove('show');
    setTimeout(() => el.remove(), 350);
  }, kind === 'error' ? 6000 : 3200);
}

/* ---------- Drop zones ---------- */
export function setupDropZone(zone, input, { accept, multiple = false, onFiles, maxBytes } ) {
  input.accept = accept;
  input.multiple = multiple;
  zone.addEventListener('click', () => input.click());
  zone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); }
  });
  input.addEventListener('change', () => {
    handleFiles(input.files);
    input.value = '';
  });
  zone.addEventListener('dragover', (e) => { e.preventDefault(); zone.classList.add('dragging'); });
  zone.addEventListener('dragleave', () => zone.classList.remove('dragging'));
  zone.addEventListener('drop', (e) => {
    e.preventDefault();
    zone.classList.remove('dragging');
    handleFiles(e.dataTransfer.files);
  });

  function handleFiles(fileList) {
    const files = [...fileList];
    if (!files.length) return;
    const err = validateFiles(files, { accept, multiple, maxBytes });
    if (err) { showError(err); return; }
    onFiles(multiple ? files : files[0]);
  }
}

export function validateFiles(files, { accept, multiple = false, maxBytes = MAX_IMAGE_BYTES } = {}) {
  const accepted = accept.split(',').map((s) => s.trim().toLowerCase());
  const count = multiple ? undefined : 1;
  if (!multiple && files.length > count) return 'Please choose a single file.';
  for (const f of files) {
    const ext = '.' + (f.name.split('.').pop() || '').toLowerCase();
    const typeOk = accepted.some((a) => a === f.type.toLowerCase() || (a.startsWith('.') && a === ext));
    if (!typeOk) return `"${f.name}" is not a supported file type.`;
    if (f.size > maxBytes) return `"${f.name}" is ${formatBytes(f.size)} — the limit is ${formatBytes(maxBytes)}.`;
    if (f.size === 0) return `"${f.name}" is empty.`;
  }
  return null;
}

export function loadImageFile(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve({ img, url, width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('This image could not be decoded — the file may be corrupted.')); };
    img.src = url;
  });
}

export function canvasToBlob(canvas, type = 'image/png', quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) reject(new Error('Export failed — your browser could not encode this image.'));
      else resolve(blob);
    }, type, quality);
  });
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function baseName(name) {
  return name.replace(/\.[^.]+$/, '');
}

/* ---------- Progress / status helpers ---------- */
export function setProgress(el, pct, label) {
  if (!el) return;
  el.hidden = false;
  el.querySelector('.fc-progress-fill').style.width = `${Math.min(100, Math.max(0, pct))}%`;
  if (label !== undefined) el.querySelector('.fc-progress-label').textContent = label;
}

export function setStatus(el, text, kind = '') {
  if (!el) return;
  el.hidden = false;
  el.textContent = text;
  el.className = `fc-status ${kind ? 'fc-status-' + kind : ''}`;
}

/* ---------- Result panel helpers ---------- */
export function showResults(el) {
  el.hidden = false;
  el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

/* ---------- Shared inline SVG icons for tool controls ---------- */
export const ICONS = {
  undo: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/></svg>',
  redo: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 14 5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/></svg>',
  trash: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2m-9 0v14a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2V6"/></svg>',
  reset: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>',
  download: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12m0 0 4-4m-4 4-4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg>',
  upload: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V3m0 0L8 7m4-4 4 4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg>',
};
