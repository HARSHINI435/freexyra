/* FreeXyra — inpainting engine: builds a mask from selection strokes/rects and
   runs true OpenCV.js inpainting (Telea / Navier-Stokes) to reconstruct the
   background from surrounding pixels. No blurring, covering or cropping. */

export class InpaintEngine {
  constructor(sourceCanvas) {
    this.source = sourceCanvas;
    this.maskCanvas = document.createElement('canvas');
    this.maskCanvas.width = sourceCanvas.width;
    this.maskCanvas.height = sourceCanvas.height;
    this.maskCtx = this.maskCanvas.getContext('2d', { willReadFrequently: true });
    this.maskCtx.fillStyle = '#000';
    this.maskCtx.fillRect(0, 0, this.maskCanvas.width, this.maskCanvas.height);
    this.resultCanvas = null;
  }

  addStroke(points, radius) {
    const ctx = this.maskCtx;
    ctx.fillStyle = '#fff';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = radius * 2;
    ctx.strokeStyle = '#fff';
    ctx.beginPath();
    if (points.length === 1) {
      ctx.arc(points[0].x, points[0].y, radius, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.moveTo(points[0].x, points[0].y);
      for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
      ctx.stroke();
    }
  }

  addRect(x, y, w, h) {
    this.maskCtx.fillStyle = '#fff';
    this.maskCtx.fillRect(x, y, w, h);
  }

  clearMask() {
    this.maskCtx.fillStyle = '#000';
    this.maskCtx.fillRect(0, 0, this.maskCanvas.width, this.maskCanvas.height);
  }

  hasSelection() {
    const ctx = this.maskCtx;
    const { data } = ctx.getImageData(0, 0, this.maskCanvas.width, this.maskCanvas.height);
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] > 0) return true;
    }
    return false;
  }

  maskIsEmpty() { return !this.hasSelection(); }

  async run(cv, { radius = 4, method = 'telea', onProgress } = {}) {
    const w = this.source.width;
    const h = this.source.height;
    if (onProgress) onProgress(15, 'Preparing image data…');

    const src = cv.imread(this.source);
    const mask = cv.imread(this.maskCanvas);
    cv.cvtColor(mask, mask, cv.COLOR_RGBA2GRAY);
    cv.threshold(mask, mask, 127, 255, cv.THRESH_BINARY);

    // dilate slightly so mask edges cover anti-aliased watermark fringes
    const dilateSize = Math.max(2, Math.round(radius / 2));
    const kernel = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(dilateSize * 2 + 1, dilateSize * 2 + 1));
    cv.dilate(mask, mask, kernel, new cv.Point(-1, -1), 1);

    const dst = new cv.Mat();
    if (onProgress) onProgress(35, 'Reconstructing background…');
    await nextFrame();

    const flags = method === 'ns' ? cv.INPAINT_NS : cv.INPAINT_TELEA;
    cv.cvtColor(src, src, cv.COLOR_RGBA2RGB); // inpaint rejects 4-channel images
    cv.inpaint(src, mask, dst, radius, flags);

    if (onProgress) onProgress(80, 'Finalizing…');
    await nextFrame();

    if (!this.resultCanvas) this.resultCanvas = document.createElement('canvas');
    this.resultCanvas.width = w;
    this.resultCanvas.height = h;
    cv.imshow(this.resultCanvas, dst);

    src.delete(); mask.delete(); dst.delete(); kernel.delete();
    if (onProgress) onProgress(100, 'Done');
    return this.resultCanvas;
  }
}

function nextFrame() {
  return new Promise((r) => requestAnimationFrame(() => r()));
}
