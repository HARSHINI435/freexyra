/* FreeXyra — tool catalog shared by search, homepage sections and tool pages */

const ICON_PATHS = {
  wand: 'M15 4V2m0 20v-2m8-8h2M2 12h2m13.7-5.7 1.4-1.4M4.9 19.1l1.4-1.4m0-11.4L4.9 4.9m14.2 14.2-1.4-1.4M12 12 3 21m9-9 9 9',
  droplet: 'M12 2.7s6.5 6.6 6.5 11.3a6.5 6.5 0 1 1-13 0C5.5 9.3 12 2.7 12 2.7Z',
  crop: 'M6 2v14a2 2 0 0 0 2 2h14M18 22V8a2 2 0 0 0-2-2H2',
  resize: 'M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7',
  eraser: 'M20 20H8.5l-5.2-5.2a1.5 1.5 0 0 1 0-2.1L13.7 2.3a1.5 1.5 0 0 1 2.1 0l5.9 5.9a1.5 1.5 0 0 1 0 2.1L11 21',
  video: 'M22 8.2c0-.5-.5-.9-1-.7l-4 1.7V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-2.2l4 1.7c.5.2 1-.2 1-.7V8.2Z',
  music: 'M9 18V5.5L21 3v12.5M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm12-2.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  compress: 'M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7',
  file: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6Zm0 0v6h6M9 15h6M9 11h2',
  qr: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zm4 0h2v2h-2zm-4 4h2v2h-2zm4 0h2v2h-2zm0-4h.01M18 18h.01',
  sparkles: 'M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3Zm7 11 .9 2.1L22 17l-2.1.9L19 20l-.9-2.1L16 17l2.1-.9L19 14ZM5 19l.7 1.6L7.4 21l-1.7.7L5 23.4l-.7-1.7L2.6 21l1.7-.4L5 19Z',
  film: 'M7 3v18M17 3v18M3 7.5h4M3 12h4M3 16.5h4M17 7.5h4M17 12h4M17 16.5h4M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5Z',
  lock: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4',
  bolt: 'M13 2 4.5 13.5H11l-1 8.5L18.5 10.5H12L13 2Z',
  shield: 'M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5l-8-3Z',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-14v5l3.5 2',
  heart: 'M12 21C7 16.5 3 13.2 3 9.1 3 6.3 5.2 4 8 4c1.6 0 3.1.8 4 2 .9-1.2 2.4-2 4-2 2.8 0 5 2.3 5 5.1 0 4.1-4 7.4-9 11.9Z',
  scissors: 'M6 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm0 12a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM20 4 8.1 15.9M8.1 8.1 20 20',
  arrow: 'M5 12h14m-6-6 6 6-6 6',
};

function icon(name, size = 24) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICON_PATHS[name] || ICON_PATHS.wand}"/></svg>`;
}

const TOOLS = [
  // Image tools
  { id: 'image-watermark-remover', name: 'Image Watermark Remover', desc: 'Erase the watermark from photos with real inpainting.', cat: 'image', icon: 'eraser', href: 'tools/image-watermark-remover.html', featured: true, popular: true, status: 'live' },
  { id: 'image-compressor', name: 'Image Compressor', desc: 'Shrink JPG, PNG and WEBP files while keeping quality.', cat: 'image', icon: 'compress', href: 'tools/image-compressor.html', popular: true, status: 'live' },
  { id: 'image-resizer', name: 'Image Resizer', desc: 'Resize to exact dimensions or social-media presets.', cat: 'image', icon: 'resize', href: 'tools/image-resizer.html', status: 'live' },
  { id: 'image-cropper', name: 'Image Cropper', desc: 'Crop with zoom, pan and aspect-ratio presets.', cat: 'image', icon: 'crop', href: 'tools/image-cropper.html', popular: true, status: 'live' },
  { id: 'image-format-converter', name: 'Image Format Converter', desc: 'Convert between PNG, JPG and WEBP with quality control.', cat: 'image', icon: 'wand', href: 'tools/image-format-converter.html', status: 'live' },
  { id: 'background-remover', name: 'Background Remover', desc: 'Cut out subjects with an on-device AI model.', cat: 'image', icon: 'droplet', href: 'tools/background-remover.html', status: 'live' },

  // Video tools
  { id: 'video-watermark-remover', name: 'Video Watermark Remover', desc: 'Blur a watermark area in your video.', cat: 'video', icon: 'wand', href: 'tools/video-watermark-remover.html', featured: true, popular: true, status: 'live' },
  { id: 'video-trimmer', name: 'Video Trimmer', desc: 'Cut videos to the exact start and end you need.', cat: 'video', icon: 'scissors', href: 'tools/video-trimmer.html', status: 'live' },
  { id: 'video-cropper', name: 'Video Cropper', desc: 'Crop your video to any region or aspect ratio.', cat: 'video', icon: 'crop', href: 'tools/video-cropper.html', status: 'live' },
  { id: 'video-compressor', name: 'Video Compressor', desc: 'Reduce video file size with resolution and quality control.', cat: 'video', icon: 'compress', href: 'tools/video-compressor.html', status: 'live' },
  { id: 'video-to-mp3', name: 'Video to MP3', desc: 'Extract the audio track from any video as an MP3.', cat: 'video', icon: 'music', href: 'tools/video-to-mp3.html', popular: true, status: 'live' },

  // PDF tools
  { id: 'pdf-merger', name: 'PDF Merger', desc: 'Combine several PDFs into one, in any order.', cat: 'pdf', group: 'Merge and split', icon: 'file', href: 'tools/pdf-merger.html', status: 'live' },
  { id: 'pdf-splitter', name: 'PDF Splitter', desc: 'Split a PDF by page ranges into separate files.', cat: 'pdf', group: 'Merge and split', icon: 'file', href: 'tools/pdf-splitter.html', status: 'live' },

  // Utility
  { id: 'qr-generator', name: 'QR Code Generator', desc: 'Create QR codes for links and text.', cat: 'utility', icon: 'qr', href: 'tools/qr-generator.html', popular: true, status: 'live' },

  // PDF conversion
  { id: 'jpg-to-pdf', name: 'JPG to PDF', desc: 'Turn JPG or PNG images into one PDF.', cat: 'pdf', group: 'Convert to PDF', icon: 'file', href: 'tools/jpg-to-pdf.html', status: 'live' },
  { id: 'word-to-pdf', name: 'Word to PDF', desc: 'Convert .docx documents to PDF.', cat: 'pdf', group: 'Convert to PDF', icon: 'file', href: 'tools/word-to-pdf.html', status: 'live' },
  { id: 'powerpoint-to-pdf', name: 'PowerPoint to PDF', desc: 'Convert .pptx slides to PDF.', cat: 'pdf', group: 'Convert to PDF', icon: 'file', href: 'tools/powerpoint-to-pdf.html', status: 'live' },
  { id: 'excel-to-pdf', name: 'Excel to PDF', desc: 'Convert .xlsx sheets to PDF.', cat: 'pdf', group: 'Convert to PDF', icon: 'file', href: 'tools/excel-to-pdf.html', status: 'live' },
  { id: 'html-to-pdf', name: 'HTML to PDF', desc: 'Convert an HTML file or code to PDF.', cat: 'pdf', group: 'Convert to PDF', icon: 'file', href: 'tools/html-to-pdf.html', status: 'live' },
  { id: 'pdf-to-jpg', name: 'PDF to JPG', desc: 'Save each PDF page as a JPG.', cat: 'pdf', group: 'Convert from PDF', icon: 'file', href: 'tools/pdf-to-jpg.html', status: 'live' },
  { id: 'pdf-to-word', name: 'PDF to Word', desc: 'Extract PDF text into an editable .docx.', cat: 'pdf', group: 'Convert from PDF', icon: 'file', href: 'tools/pdf-to-word.html', status: 'live' },
  { id: 'pdf-to-powerpoint', name: 'PDF to PowerPoint', desc: 'Turn PDF pages into .pptx slides.', cat: 'pdf', group: 'Convert from PDF', icon: 'file', href: 'tools/pdf-to-powerpoint.html', status: 'live' },
  { id: 'pdf-to-excel', name: 'PDF to Excel', desc: 'Extract PDF text and tables into .xlsx.', cat: 'pdf', group: 'Convert from PDF', icon: 'file', href: 'tools/pdf-to-excel.html', status: 'live' },
  { id: 'pdf-to-pdfa', name: 'PDF to PDF/A', desc: 'Make an image-based PDF/A-2b copy.', cat: 'pdf', group: 'Convert from PDF', icon: 'file', href: 'tools/pdf-to-pdfa.html', status: 'live' },
];

const SECTIONS = [
  { key: 'image', title: 'Image Tools', sub: 'Clean up, resize, crop and convert photos — all inside your browser.' },
  { key: 'video', title: 'Video Tools', sub: 'Trim, crop, compress and extract audio from your videos locally.' },
  { key: 'pdf', title: 'PDF Tools', sub: 'Merge, split and convert documents without uploading them anywhere.' },
  { key: 'utility', title: 'Utility Tools', sub: 'Everyday helpers like QR codes, ready in seconds.' },
];

/* expose for classic inline scripts and shell.js */
Object.assign(window, { FREEXYRA_TOOLS: TOOLS, FREEXYRA_SECTIONS: SECTIONS, renderSections, renderFeatured, renderPopular, fcIcon: icon });

function toolCard(t) {
  return `
  <a class="tool-card reveal" href="${t.href}" data-name="${t.name.toLowerCase()}">
    <span class="tc-icon">${icon(t.icon, 22)}</span>
    <h3>${t.name}</h3>
    <p>${t.desc}</p>
    <span class="tc-cta">Open tool ${icon('arrow', 15)}</span>
  </a>`;
}

function renderSections() {
  const mount = document.getElementById('toolSections');
  if (!mount) return;
  mount.innerHTML = SECTIONS.map((s) => {
    const tools = TOOLS.filter((t) => t.cat === s.key);
    if (!tools.length) return '';
    return `
    <section class="section ${s.key === 'video' || s.key === 'utility' ? 'tinted' : ''}" id="${s.key}-tools">
      <div class="container">
        <div class="section-head">
          <span class="eyebrow">${s.title}</span>
          <h2>${s.title.replace(' Tools', '')} tools that actually work</h2>
          <p>${s.sub}</p>
        </div>
        ${[...new Set(tools.map((t) => t.group))].map((g) => `${g ? `<h3 class="group-title">${g}</h3>` : ''}<div class="tool-grid">${tools.filter((t) => t.group === g).map(toolCard).join('')}</div>`).join('')}
      </div>
    </section>`;
  }).join('');
}

function renderFeatured() {
  const mount = document.getElementById('featuredGrid');
  if (!mount) return;
  const featured = TOOLS.filter((t) => t.featured);
  mount.innerHTML = featured.map((t) => `
    <a class="featured-card reveal" href="${t.href}">
      <span class="fc-tag">Most wanted</span>
      <span class="fc-icon">${icon(t.icon, 26)}</span>
      <h3>${t.name}</h3>
      <p>${t.desc}</p>
      <span class="fc-link">Open tool ${icon('arrow', 16)}</span>
    </a>`).join('');
}

function renderPopular() {
  const mount = document.getElementById('popularGrid');
  if (!mount) return;
  const popular = TOOLS.filter((t) => t.popular);
  mount.innerHTML = popular.map(toolCard).join('');
}
