/* FreeXyra — PDF conversion tools. Everything runs in the browser; libraries load from jsDelivr. */
import { setupDropZone, showError, formatBytes, baseName, setProgress, ICONS } from '../tool-utils.js';

const app = document.getElementById('app');
const tool = app.dataset.tool;
const CDN = 'https://cdn.jsdelivr.net/npm/';
const LIBS = {
  PDFLib: 'pdf-lib@1.17.1/dist/pdf-lib.min.js', JSZip: 'jszip@3.10.1/dist/jszip.min.js', docx: 'docx@9.8.1/dist/index.iife.js',
  PptxGenJS: 'pptxgenjs@4.0.1/dist/pptxgen.bundle.js', mammoth: 'mammoth@1.11.0/mammoth.browser.min.js',
};
const loading = {};
function lib(name) {
  if (window[name]) return Promise.resolve(window[name]);
  loading[name] ||= new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = CDN + LIBS[name];
    s.onload = () => res(window[name]);
    s.onerror = () => { delete loading[name]; s.remove(); rej(new Error('Could not load a required library. Check your connection and try again.')); };
    document.head.append(s);
  });
  return loading[name];
}
async function openPdf(file) {
  const base = `${CDN}pdfjs-dist@6.2.108/`;
  const pdfjs = await import(/* @vite-ignore */ `${base}legacy/build/pdf.min.mjs`);
  pdfjs.GlobalWorkerOptions.workerSrc = `${base}legacy/build/pdf.worker.min.mjs`;
  try {
    const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), cMapUrl: `${base}cmaps/`, cMapPacked: true, standardFontDataUrl: `${base}standard_fonts/`, wasmUrl: `${base}wasm/` }).promise;
    if (doc.numPages > 200) throw new Error('This PDF has more than 200 pages. Split it first.');
    return doc;
  } catch (e) {
    throw new Error(e.name === 'PasswordException' ? 'This PDF is password protected.' : e.message.includes('200') ? e.message : 'This PDF could not be read.');
  }
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const canvasBlob = (c) => new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('The page is too large to render.'))), 'image/jpeg', 0.92));
const progress = (i, n) => setProgress(app.querySelector('.fc-progress'), (i / n) * 100, `Converting ${i} of ${n}…`);
const pdfBlob = async (doc, opts) => new Blob([await doc.save(opts)], { type: 'application/pdf' });

async function renderPage(pdf, i, scale = 2) {
  const page = await pdf.getPage(i);
  const size = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: Math.min(scale, 4000 / Math.max(size.width, size.height)) });
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.ceil(viewport.width), height: Math.ceil(viewport.height) });
  await page.render({ canvas, canvasContext: canvas.getContext('2d'), viewport, background: '#fff' }).promise;
  return { canvas, width: size.width, height: size.height };
}

/* ---------- HTML -> PDF (also used for Word, Excel and PowerPoint) ---------- */
// Layout happens in a script-less sandboxed frame; the CSP blocks every network request from the document.
const CSP = '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; img-src data:; font-src data:">';
async function htmlToPdf(docs, pageW, pageH, margin) {
  const { PDFDocument } = await lib('PDFLib');
  const out = await PDFDocument.create();
  const cw = pageW - margin * 2, ch = pageH - margin * 2;
  for (const [n, html] of docs.entries()) {
    const frame = document.createElement('iframe');
    frame.setAttribute('sandbox', 'allow-same-origin');
    frame.style.cssText = `position:fixed;left:-20000px;top:0;border:0;width:${cw}px;height:${ch}px`;
    const loaded = new Promise((r) => { frame.onload = r; });
    frame.srcdoc = `<!doctype html>${CSP}${html.replace(/<!doctype[^>]*>/i, '')}`;
    document.body.append(frame);
    try {
      await loaded;
      const d = frame.contentDocument;
      d.querySelectorAll('script,iframe,object,embed,link,meta,base,noscript,video,audio').forEach((e) => e.remove());
      d.querySelectorAll('*').forEach((e) => {
        if (e.localName.includes(':')) return e.replaceWith(...e.childNodes);
        [...e.attributes].forEach((a) => { if (!/^[A-Za-z_][\w.-]*$/.test(a.name) && a.name !== 'xmlns') e.removeAttributeNode(a); });
      });
      const comments = d.createTreeWalker(d, NodeFilter.SHOW_COMMENT), dead = [];
      while (comments.nextNode()) dead.push(comments.currentNode);
      dead.forEach((c) => c.remove());

      const width = Math.max(cw, Math.min(6000, d.documentElement.scrollWidth));
      frame.style.width = `${width}px`;
      const scale = cw / width, slice = Math.floor(ch / scale);
      const height = Math.max(1, Math.ceil(d.documentElement.getBoundingClientRect().height));
      // Boxes that a page break must not cut through: text lines, images, table rows.
      const boxes = [...d.querySelectorAll('img,tr')].map((e) => e.getBoundingClientRect());
      const text = d.createTreeWalker(d.body, NodeFilter.SHOW_TEXT), range = d.createRange();
      while (text.nextNode()) { range.selectNodeContents(text.currentNode); boxes.push(...range.getClientRects()); }
      const xhtml = new XMLSerializer().serializeToString(d.documentElement).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '');

      for (let y = 0; y < height;) {
        let end = y + slice, moved = end < height;
        while (moved) {
          moved = false;
          for (const b of boxes) if (b.top < end && b.bottom > end && b.top > y + slice / 2) { end = Math.floor(b.top); moved = true; }
        }
        end = Math.min(end, height);
        const h = Math.max(1, end - y);
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${h}"><foreignObject x="0" y="${-y}" width="${width}" height="${height}">${xhtml}</foreignObject></svg>`;
        const img = new Image();
        img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
        await img.decode().catch(() => { throw new Error('This document contains markup that could not be rendered.'); });
        const k = Math.min(2, 3000 / width);
        const c = Object.assign(document.createElement('canvas'), { width: Math.round(width * k), height: Math.round(h * k) });
        const g = c.getContext('2d');
        g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
        const jpg = await out.embedJpg(await (await canvasBlob(c)).arrayBuffer());
        c.width = 0;
        const page = out.addPage([pageW * 0.75, pageH * 0.75]);
        page.drawImage(jpg, { x: margin * 0.75, y: (pageH - margin - h * scale) * 0.75, width: cw * 0.75, height: h * scale * 0.75 });
        if (out.getPageCount() > 300) throw new Error('The document is longer than 300 pages.');
        y = end;
      }
    } finally { frame.remove(); }
    progress(n + 1, docs.length);
  }
  return pdfBlob(out);
}
const sheet = (body, css = '') => `<html><head><style>body{font:14px/1.5 Arial,sans-serif;color:#111;margin:0;overflow-wrap:break-word}img{max-width:100%}table{border-collapse:collapse}td,th{border:1px solid #999;padding:3px 7px;vertical-align:top}${css}</style></head><body>${body}</body></html>`;

/* ---------- Office file reading ---------- */
async function openZip(file) {
  const JSZip = await lib('JSZip');
  const zip = await JSZip.loadAsync(await file.arrayBuffer()).catch(() => { throw new Error('This file is damaged, password protected or an old binary format.'); });
  const xml = async (path) => {
    const f = zip.file(path);
    return f ? new DOMParser().parseFromString(await f.async('string'), 'application/xml') : null;
  };
  const rels = async (path) => {
    const at = path.lastIndexOf('/'), dir = path.slice(0, at), doc = await xml(`${dir}/_rels/${path.slice(at + 1)}.rels`);
    return Object.fromEntries(all(doc, 'Relationship').map((r) => {
      const parts = [];
      const target = r.getAttribute('Target');
      (target.startsWith('/') ? target.slice(1) : `${dir}/${target}`).split('/').forEach((p) => (p === '..' ? parts.pop() : parts.push(p)));
      return [r.getAttribute('Id'), { path: parts.join('/'), type: r.getAttribute('Type') }];
    }));
  };
  return { zip, xml, rels };
}
const all = (node, name) => (node ? [...node.getElementsByTagNameNS('*', name)] : []);
const one = (node, name) => all(node, name)[0];
const relId = (e, name = 'id') => e.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', name);

async function excelDocs(file) {
  const { xml, rels } = await openZip(file);
  const book = await xml('xl/workbook.xml');
  if (!book) throw new Error('This is not an .xlsx workbook.');
  const links = await rels('xl/workbook.xml');
  const strings = all(await xml('xl/sharedStrings.xml'), 'si').map((s) => all(s, 't').filter((t) => t.parentNode.localName !== 'rPh').map((t) => t.textContent).join(''));
  const styles = await xml('xl/styles.xml');
  const custom = Object.fromEntries(all(styles, 'numFmt').map((f) => [f.getAttribute('numFmtId'), f.getAttribute('formatCode')]));
  const formats = all(one(styles, 'cellXfs'), 'xf').map((x) => +x.getAttribute('numFmtId'));
  const show = (cell) => {
    const t = cell.getAttribute('t');
    if (t === 'inlineStr') return all(cell, 't').map((x) => x.textContent).join('');
    const v = one(cell, 'v')?.textContent ?? '';
    if (t === 's') return strings[+v] ?? '';
    if (t === 'b') return v === '1' ? 'TRUE' : 'FALSE';
    if (t === 'str' || t === 'e' || v === '') return v;
    const id = formats[+cell.getAttribute('s') || 0], code = (custom[id] || '').replace(/"[^"]*"|\[[^\]]*\]/g, '');
    if ((id >= 14 && id <= 22) || /[dy]/i.test(code)) return new Date(Math.round((+v - 25569) * 86400000)).toISOString().slice(0, 10);
    if (id === 9 || id === 10 || code.includes('%')) return `${+(+v * 100).toFixed(2)}%`;
    return String(+(+v).toPrecision(12));
  };
  const docs = [];
  for (const s of all(book, 'sheet')) {
    if (s.getAttribute('state')?.includes('idden')) continue;
    const data = await xml(links[relId(s)]?.path);
    let rows = '', last = 0, maxCol = 0, count = 0;
    const parsed = all(data, 'row').map((row) => [+row.getAttribute('r'), all(row, 'c').map((c) => {
      const col = [...(c.getAttribute('r') || 'A').replace(/\d/g, '')].reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0);
      const value = show(c);
      if (value !== '') maxCol = Math.max(maxCol, col);
      return [col, value];
    })]);
    for (const [r, cells] of parsed) {
      if (!cells.some(([, v]) => v !== '')) continue;
      if (++count > 3000 || maxCol > 100) throw new Error('This sheet is too large (limit: 3000 rows, 100 columns).');
      const map = Object.fromEntries(cells);
      if (last && r > last + 1) rows += `<tr><td colspan="${maxCol}">&#160;</td></tr>`;
      rows += `<tr>${Array.from({ length: maxCol }, (_, i) => `<td>${esc(map[i + 1] ?? '')}</td>`).join('')}</tr>`;
      last = r;
    }
    if (rows) docs.push(sheet(`<h3>${esc(s.getAttribute('name'))}</h3><table>${rows}</table>`, 'td{white-space:pre}'));
  }
  if (!docs.length) throw new Error('No cell data found in this workbook.');
  return docs;
}

async function slideDocs(file) {
  const { zip, xml, rels } = await openZip(file);
  const pres = await xml('ppt/presentation.xml');
  if (!pres) throw new Error('This is not a .pptx presentation.');
  const size = one(pres, 'sldSz'), px = (emu) => +emu / 9525;
  const W = Math.round(px(size.getAttribute('cx'))), H = Math.round(px(size.getAttribute('cy')));
  const links = await rels('ppt/presentation.xml');
  const colour = (node) => { const c = one(one(node, 'solidFill'), 'srgbClr'); return c ? `#${c.getAttribute('val').replace(/[^0-9a-f]/gi, '')}` : ''; };
  const docs = [];
  for (const id of all(pres, 'sldId')) {
    const path = links[relId(id)].path, slide = await xml(path), slideRels = await rels(path);
    const layoutPath = Object.values(slideRels).find((r) => r.type.endsWith('slideLayout'))?.path;
    const layout = layoutPath && await xml(layoutPath);
    const masterPath = layoutPath && Object.values(await rels(layoutPath)).find((r) => r.type.endsWith('slideMaster'))?.path;
    const master = masterPath && await xml(masterPath);
    // Placeholders often take their position from the layout or master.
    const inherited = (ph) => {
      for (const doc of [layout, master]) {
        const match = all(doc, 'sp').find((s) => { const p = one(s, 'ph'); return p && ((ph.getAttribute('idx') && p.getAttribute('idx') === ph.getAttribute('idx')) || (p.getAttribute('type') || 'body').replace('ctrT', 't') === (ph.getAttribute('type') || 'body').replace('ctrT', 't')); });
        if (match && one(match, 'off')) return match;
      }
      return null;
    };
    let body = '';
    for (const node of all(one(slide, 'spTree'), '*').filter((e) => ['sp', 'pic', 'graphicFrame'].includes(e.localName))) {
      const ph = one(node, 'ph');
      const from = one(node, 'off') ? node : ph && inherited(ph);
      if (!from) continue;
      const off = one(from, 'off'), ext = one(from, 'ext') && all(from, 'ext').find((e) => e.hasAttribute('cx'));
      const box = `position:absolute;left:${px(off.getAttribute('x'))}px;top:${px(off.getAttribute('y'))}px;width:${px(ext?.getAttribute('cx') || 0)}px;height:${px(ext?.getAttribute('cy') || 0)}px`;
      if (node.localName === 'pic') {
        const media = slideRels[relId(one(node, 'blip'), 'embed')]?.path;
        const kind = media?.split('.').pop().toLowerCase().replace('jpg', 'jpeg').replace('svg', 'svg+xml');
        if (['png', 'jpeg', 'gif', 'bmp', 'webp', 'svg+xml'].includes(kind) && zip.file(media)) body += `<img style="${box}" src="data:image/${kind};base64,${await zip.file(media).async('base64')}"/>`;
      } else if (node.localName === 'graphicFrame') {
        const rows = all(node, 'tr').map((tr) => `<tr>${all(tr, 'tc').map((tc) => `<td>${esc(all(tc, 't').map((t) => t.textContent).join(''))}</td>`).join('')}</tr>`).join('');
        if (rows) body += `<table style="${box};font-size:18px">${rows}</table>`;
      } else {
        const title = /title/i.test(ph?.getAttribute('type') || '');
        const paras = all(node, 'p').map((p) => {
          const align = { ctr: 'center', r: 'right' }[one(p, 'pPr')?.getAttribute('algn')] || (ph?.getAttribute('type') === 'ctrTitle' ? 'center' : 'left');
          const runs = all(p, 'r').map((r) => {
            const pr = one(r, 'rPr'), pt = +pr?.getAttribute('sz') / 100 || (title ? 40 : 18);
            return `<span style="font-size:${pt * 4 / 3}px;${pr?.getAttribute('b') === '1' ? 'font-weight:bold;' : ''}${pr?.getAttribute('i') === '1' ? 'font-style:italic;' : ''}color:${colour(pr) || 'inherit'}">${esc(one(r, 't')?.textContent || '')}</span>`;
          }).join('');
          return `<div style="text-align:${align};min-height:1em">${runs}</div>`;
        }).join('');
        body += `<div style="${box};background:${colour(one(node, 'spPr') && { getElementsByTagNameNS: (a, n) => [...one(node, 'spPr').children].filter((c) => c.localName === n) }) || 'transparent'};line-height:1.2">${paras}</div>`;
      }
    }
    docs.push(`<html><head><style>body{margin:0;width:${W}px;height:${H}px;overflow:hidden;position:relative;font-family:Arial,sans-serif;background:${colour(one(slide, 'bg')) || '#fff'}}table{border-collapse:collapse}td{border:1px solid #999;padding:4px}</style></head><body>${body}</body></html>`);
  }
  if (!docs.length) throw new Error('No slides found.');
  return { docs, W, H };
}

/* ---------- PDF text extraction ---------- */
async function textPages(pdf) {
  const pages = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const { items } = await (await pdf.getPage(i)).getTextContent();
    const lines = [];
    for (const it of items.filter((t) => t.str?.trim()).sort((a, b) => b.transform[5] - a.transform[5])) {
      const y = it.transform[5], size = Math.hypot(it.transform[2], it.transform[3]) || 10;
      let line = lines[lines.length - 1];
      if (!line || Math.abs(line.y - y) > size * 0.5) lines.push(line = { y, size, items: [] });
      line.items.push({ x: it.transform[4], w: it.width, s: it.str });
    }
    for (const line of lines) {
      line.cells = [];
      let end = -1e9;
      for (const it of line.items.sort((a, b) => a.x - b.x)) {
        const gap = it.x - end;
        if (gap > line.size * 1.2 || !line.cells.length) line.cells.push({ x: it.x, text: it.s });
        else line.cells[line.cells.length - 1].text += (gap > line.size * 0.15 ? ' ' : '') + it.s;
        end = it.x + it.w;
      }
    }
    pages.push(lines);
    progress(i, pdf.numPages);
  }
  if (!pages.some((p) => p.length)) throw new Error('No selectable text found. Scanned PDFs need OCR, which this tool does not do.');
  return pages;
}

async function xlsx(pages) {
  const JSZip = await lib('JSZip'), zip = new JSZip();
  const xmlText = (s) => esc(s.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, ''));
  const ref = (c) => (c > 25 ? ref(Math.floor(c / 26) - 1) : '') + String.fromCharCode(65 + (c % 26));
  const ns = 'http://schemas.openxmlformats.org/';
  pages.forEach((lines, p) => {
    const cols = [];
    lines.flatMap((l) => l.cells.map((c) => c.x)).sort((a, b) => a - b).forEach((x) => { if (!cols.length || x - cols[cols.length - 1] > 12) cols.push(x); });
    const rows = lines.map((l, r) => {
      const values = [];
      l.cells.forEach((c) => {
        let i = cols.reduce((best, x, k) => (x <= c.x + 1 ? k : best), 0);
        while (values[i] !== undefined) i++;
        values[i] = c.text.trim();
      });
      return `<row r="${r + 1}">${values.map((v, i) => (v === undefined ? '' : /^-?(0|[1-9]\d{0,13})(\.\d+)?$/.test(v) ? `<c r="${ref(i)}${r + 1}"><v>${v}</v></c>` : `<c r="${ref(i)}${r + 1}" t="inlineStr"><is><t xml:space="preserve">${xmlText(v)}</t></is></c>`)).join('')}</row>`;
    }).join('');
    zip.file(`xl/worksheets/sheet${p + 1}.xml`, `<worksheet xmlns="${ns}spreadsheetml/2006/main"><sheetData>${rows}</sheetData></worksheet>`);
  });
  const each = (fn) => pages.map((_, i) => fn(i + 1)).join('');
  zip.file('[Content_Types].xml', `<Types xmlns="${ns}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${each((i) => `<Override PartName="/xl/worksheets/sheet${i}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`)}</Types>`);
  zip.file('_rels/.rels', `<Relationships xmlns="${ns}package/2006/relationships"><Relationship Id="rId1" Type="${ns}officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
  zip.file('xl/workbook.xml', `<workbook xmlns="${ns}spreadsheetml/2006/main" xmlns:r="${ns}officeDocument/2006/relationships"><sheets>${each((i) => `<sheet name="Page ${i}" sheetId="${i}" r:id="rId${i}"/>`)}</sheets></workbook>`);
  zip.file('xl/_rels/workbook.xml.rels', `<Relationships xmlns="${ns}package/2006/relationships">${each((i) => `<Relationship Id="rId${i}" Type="${ns}officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i}.xml"/>`)}</Relationships>`);
  return zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

/* ---------- PDF/A-2b: image-only pages, sRGB output intent and XMP metadata ---------- */
const SRGB = 'AAACTGxjbXMEQAAAbW50clJHQiBYWVogB+oADAAZAAoALwA5YWNzcEFQUEwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPbWAAEAAAAA0y1sY21zAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAALZGVzYwAAAQgAAAA2Y3BydAAAAUAAAABMd3RwdAAAAYwAAAAUY2hhZAAAAaAAAAAsclhZWgAAAcwAAAAUYlhZWgAAAeAAAAAUZ1hZWgAAAfQAAAAUclRSQwAAAggAAAAgZ1RSQwAAAggAAAAgYlRSQwAAAggAAAAgY2hybQAAAigAAAAkbWx1YwAAAAAAAAABAAAADGVuVVMAAAAaAAAAHABzAFIARwBCACAAYgB1AGkAbAB0AC0AaQBuAABtbHVjAAAAAAAAAAEAAAAMZW5VUwAAADAAAAAcAE4AbwAgAGMAbwBwAHkAcgBpAGcAaAB0ACwAIAB1AHMAZQAgAGYAcgBlAGUAbAB5WFlaIAAAAAAAAPbWAAEAAAAA0y1zZjMyAAAAAAABDEIAAAXe///zJQAAB5MAAP2Q///7of///aIAAAPcAADAblhZWiAAAAAAAABvoAAAOPUAAAOQWFlaIAAAAAAAACSfAAAPhAAAtsNYWVogAAAAAAAAYpcAALeHAAAY2XBhcmEAAAAAAAMAAAACZmYAAPKnAAANWQAAE9AAAApbY2hybQAAAAAAAwAAAACj1wAAVHsAAEzNAACZmgAAJmYAAA9c';
async function pdfa(pdf) {
  const { PDFDocument, PDFName, PDFString, PDFHexString } = await lib('PDFLib');
  const out = await PDFDocument.create({ updateMetadata: false });
  for (let i = 1; i <= pdf.numPages; i++) {
    const { canvas, width, height } = await renderPage(pdf, i);
    const jpg = await out.embedJpg(await (await canvasBlob(canvas)).arrayBuffer());
    canvas.width = 0;
    out.addPage([width, height]).drawImage(jpg, { x: 0, y: 0, width, height });
    progress(i, pdf.numPages);
  }
  const ctx = out.context;
  const profile = ctx.register(ctx.stream(Uint8Array.from(atob(SRGB), (c) => c.charCodeAt(0)), { N: 3 }));
  const intent = ctx.register(ctx.obj({ Type: 'OutputIntent', S: 'GTS_PDFA1', OutputConditionIdentifier: PDFString.of('sRGB'), Info: PDFString.of('sRGB'), DestOutputProfile: profile }));
  out.catalog.set(PDFName.of('OutputIntents'), ctx.obj([intent]));
  const xmp = '<?xpacket begin="\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:pdfaid="http://www.aiim.org/pdfa/ns/id/"><pdfaid:part>2</pdfaid:part><pdfaid:conformance>B</pdfaid:conformance></rdf:Description></rdf:RDF></x:xmpmeta><?xpacket end="w"?>';
  out.catalog.set(PDFName.of('Metadata'), ctx.register(ctx.stream(new TextEncoder().encode(xmp), { Type: 'Metadata', Subtype: 'XML' })));
  const id = PDFHexString.of([...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join(''));
  ctx.trailerInfo.ID = ctx.obj([id, id]);
  return pdfBlob(out, { useObjectStreams: false });
}

/* ---------- Converters: each returns [[blob, filename], ...] ---------- */
const converters = {
  'jpg-pdf': async (files) => {
    const { PDFDocument } = await lib('PDFLib'), out = await PDFDocument.create();
    for (const [i, file] of files.entries()) {
      const bitmap = await createImageBitmap(file).catch(() => { throw new Error(`"${file.name}" is not a readable image.`); });
      const c = Object.assign(document.createElement('canvas'), { width: bitmap.width, height: bitmap.height }), g = c.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bitmap, 0, 0);
      const jpg = await out.embedJpg(await (await canvasBlob(c)).arrayBuffer());
      out.addPage([jpg.width * 0.75, jpg.height * 0.75]).drawImage(jpg, { x: 0, y: 0, width: jpg.width * 0.75, height: jpg.height * 0.75 });
      progress(i + 1, files.length);
    }
    return [[await pdfBlob(out), `${baseName(files[0].name)}.pdf`]];
  },
  'word-pdf': async ([file]) => {
    const mammoth = await lib('mammoth');
    const { value } = await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() }).catch(() => { throw new Error('This is not a readable .docx file.'); });
    return [[await htmlToPdf([sheet(value)], 794, 1123, 72), `${baseName(file.name)}.pdf`]];
  },
  'excel-pdf': async ([file]) => [[await htmlToPdf(await excelDocs(file), 1123, 794, 40), `${baseName(file.name)}.pdf`]],
  'ppt-pdf': async ([file]) => {
    const { docs, W, H } = await slideDocs(file);
    return [[await htmlToPdf(docs, W, H, 0), `${baseName(file.name)}.pdf`]];
  },
  'html-pdf': async ([file]) => [[await htmlToPdf([file ? await file.text() : app.querySelector('textarea').value], 794, 1123, 48), `${file ? baseName(file.name) : 'page'}.pdf`]],
  'pdf-jpg': async ([file]) => {
    const pdf = await openPdf(file), out = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const { canvas } = await renderPage(pdf, i);
      out.push([await canvasBlob(canvas), `${baseName(file.name)}-page-${i}.jpg`]);
      canvas.width = 0;
      progress(i, pdf.numPages);
    }
    if (out.length > 1) {
      const zip = new (await lib('JSZip'))();
      out.forEach(([blob, name]) => zip.file(name, blob));
      out.unshift([await zip.generateAsync({ type: 'blob' }), `${baseName(file.name)}-all-pages.zip`]);
    }
    return out;
  },
  'pdf-word': async ([file]) => {
    const pages = await textPages(await openPdf(file));
    const { Document, Packer, Paragraph, TextRun } = await lib('docx');
    const children = pages.flatMap((lines, p) => (lines.length ? lines : [{ cells: [], size: 10 }]).map((l, i) => new Paragraph({
      pageBreakBefore: p > 0 && i === 0,
      children: [new TextRun({ text: l.cells.map((c) => c.text).join('\t').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, ''), size: Math.round(Math.min(72, Math.max(7, l.size)) * 2) })],
    })));
    return [[await Packer.toBlob(new Document({ sections: [{ children }] })), `${baseName(file.name)}.docx`]];
  },
  'pdf-excel': async ([file]) => [[await xlsx(await textPages(await openPdf(file))), `${baseName(file.name)}.xlsx`]],
  'pdf-ppt': async ([file]) => {
    const pdf = await openPdf(file), PptxGenJS = await lib('PptxGenJS'), deck = new PptxGenJS();
    let W, H;
    for (let i = 1; i <= pdf.numPages; i++) {
      const { canvas, width, height } = await renderPage(pdf, i);
      if (i === 1) { W = width / 72; H = height / 72; deck.defineLayout({ name: 'PDF', width: W, height: H }); deck.layout = 'PDF'; }
      const k = Math.min(W / (width / 72), H / (height / 72)), w = (width / 72) * k, h = (height / 72) * k;
      deck.addSlide().addImage({ data: canvas.toDataURL('image/jpeg', 0.92), x: (W - w) / 2, y: (H - h) / 2, w, h });
      canvas.width = 0;
      progress(i, pdf.numPages);
    }
    return [[await deck.write({ outputType: 'blob' }), `${baseName(file.name)}.pptx`]];
  },
  'pdf-pdfa': async ([file]) => [[await pdfa(await openPdf(file)), `${baseName(file.name)}-pdfa.pdf`]],
};

/* ---------- Interface ---------- */
const PDF = 'application/pdf,.pdf';
const ACCEPT = {
  'jpg-pdf': ['image/jpeg,image/png,.jpg,.jpeg,.png', 'JPG or PNG images'], 'word-pdf': ['.docx', 'Word (.docx)'],
  'excel-pdf': ['.xlsx', 'Excel (.xlsx)'], 'ppt-pdf': ['.pptx', 'PowerPoint (.pptx)'], 'html-pdf': ['text/html,.html,.htm', 'HTML'],
};
let urls = [];
function start(files = []) {
  urls.forEach(URL.revokeObjectURL); urls = [];
  const [accept, label] = ACCEPT[tool] || [PDF, 'PDF'];
  const many = tool === 'jpg-pdf';
  app.innerHTML = `<div class="drop-zone" tabindex="0" role="button"><span class="dz-icon">${ICONS.upload}</span><h3>Drop ${label} here or click to browse</h3><p class="dz-hint">Up to 50 MB${many ? ' each' : ''}. Processed on your device.</p></div><input type="file" hidden>
    <ol id="files"></ol>
    ${tool === 'html-pdf' ? '<div class="control"><label for="code">Or paste HTML</label><textarea id="code" rows="8" style="width:100%"></textarea></div>' : ''}
    <div class="action-row"><button type="button" class="btn btn-primary" id="go">Convert</button><button type="button" class="btn" id="reset">Start over</button></div>
    <div class="fc-progress" hidden><div class="fc-progress-track"><div class="fc-progress-fill"></div></div><p class="fc-progress-label" aria-live="polite"></p></div><div id="out"></div>`;
  const list = () => app.querySelector('#files').replaceChildren(...files.map((f) => Object.assign(document.createElement('li'), { textContent: `${f.name} (${formatBytes(f.size)})` })));
  list();
  setupDropZone(app.querySelector('.drop-zone'), app.querySelector('input[type=file]'), {
    accept, multiple: many, maxBytes: 50 * 1048576,
    onFiles: (added) => { const next = [].concat(added); files = many ? [...files, ...next] : next.slice(0, 1); list(); app.querySelector('#out').innerHTML = ''; },
  });
  app.querySelector('#reset').onclick = () => start();
  app.querySelector('#go').onclick = async (e) => {
    const out = app.querySelector('#out');
    out.innerHTML = '';
    if (!files.length && !app.querySelector('textarea')?.value.trim()) return showError('Add a file first.');
    const controls = app.querySelectorAll('button, input, textarea');
    controls.forEach((c) => { c.disabled = true; });
    try {
      progress(0, 1);
      for (const [blob, name] of await converters[tool](files)) {
        const url = URL.createObjectURL(blob);
        urls.push(url);
        const card = Object.assign(document.createElement('div'), { className: 'result-card' });
        card.innerHTML = '<p class="result-meta"></p><a class="btn btn-primary">Download</a>';
        card.firstChild.textContent = `${name} · ${formatBytes(blob.size)}`;
        Object.assign(card.lastChild, { href: url, download: name });
        out.append(card);
      }
    } catch (err) { showError(err?.message || 'Conversion failed.'); }
    controls.forEach((c) => { c.disabled = false; });
    app.querySelector('.fc-progress').hidden = true;
  };
}
start();
