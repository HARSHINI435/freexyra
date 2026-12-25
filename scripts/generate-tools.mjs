import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const ICONS = {
  eraser: '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 20H8.5l-5.2-5.2a1.5 1.5 0 0 1 0-2.1L13.7 2.3a1.5 1.5 0 0 1 2.1 0l5.9 5.9a1.5 1.5 0 0 1 0 2.1L11 21"/></svg>',
  compress: '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7"/></svg>',
  resize: '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>',
  crop: '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2v14a2 2 0 0 0 2 2h14M18 22V8a2 2 0 0 0-2-2H2"/></svg>',
  wand: '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M15 4V2m0 20v-2m8-8h2M2 12h2m13.7-5.7 1.4-1.4M4.9 19.1l1.4-1.4m0-11.4L4.9 4.9m14.2 14.2-1.4-1.4M12 12 3 21"/></svg>',
  droplet: '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.7s6.5 6.6 6.5 11.3a6.5 6.5 0 1 1-13 0C5.5 9.3 12 2.7 12 2.7Z"/></svg>',
  scissors: '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm0 12a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM20 4 8.1 15.9M8.1 8.1 20 20"/></svg>',
  music: '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5.5L21 3v12.5M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm12-2.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z"/></svg>',
  file: '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6Zm0 0v6h6M9 15h6M9 11h2"/></svg>',
  qr: '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zm4 0h2v2h-2zm-4 4h2v2h-2zm4 0h2v2h-2z"/></svg>',
  sparkles: '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3Z"/></svg>',
  film: '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 3v18M17 3v18M3 7.5h4M3 12h4M3 16.5h4M17 7.5h4M17 12h4M17 16.5h4M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5Z"/></svg>',
};

const SECTION_LABELS = { image: 'Image Tools', video: 'Video Tools', pdf: 'PDF Tools', ai: 'AI Studio', utility: 'Utility Tools' };

// Parsed from js/tools-data.js TOOLS entries
const TOOLS = [
  ['image-watermark-remover', 'Image Watermark Remover', 'Erase the watermark from photos with real inpainting', 'image', 'eraser'],
  ['image-compressor', 'Image Compressor', 'Shrink JPG, PNG and WEBP files while keeping quality', 'image', 'compress'],
  ['image-resizer', 'Image Resizer', 'Resize to exact dimensions or social-media presets', 'image', 'resize'],
  ['image-cropper', 'Image Cropper', 'Crop with zoom, pan and aspect-ratio presets', 'image', 'crop'],
  ['image-format-converter', 'Image Format Converter', 'Convert between PNG, JPG and WEBP with quality control', 'image', 'wand'],
  ['background-remover', 'Background Remover', 'Cut out subjects with an on-device AI model', 'image', 'droplet'],
  ['video-watermark-remover', 'Video Watermark Remover', 'Remove watermarks from video frames with inpainting', 'video', 'wand'],
  ['video-trimmer', 'Video Trimmer', 'Cut videos to the exact start and end you need', 'video', 'scissors'],
  ['video-cropper', 'Video Cropper', 'Crop your video to any region or aspect ratio', 'video', 'crop'],
  ['video-compressor', 'Video Compressor', 'Reduce video file size with resolution and quality control', 'video', 'compress'],
  ['video-to-mp3', 'Video to MP3', 'Extract the audio track from any video as an MP3', 'video', 'music'],
  ['pdf-merger', 'PDF Merger', 'Combine several PDFs into one, in any order', 'pdf', 'file'],
  ['pdf-splitter', 'PDF Splitter', 'Split a PDF by page ranges into separate files', 'pdf', 'file'],
  ['qr-generator', 'QR Code Generator', 'Create QR codes for links, text, email and phone', 'utility', 'qr'],
  ['ai-text-to-video', 'AI Text-to-Video', 'Describe a scene and generate a video from text', 'ai', 'sparkles'],
  ['ai-image-to-video', 'AI Image-to-Video', 'Animate a still image with a movement prompt', 'ai', 'film'],
];

mkdirSync('tools', { recursive: true });
let template = readFileSync('scripts/tool-template.html', 'utf8');

for (const [id, name, desc, cat, icon] of TOOLS) {
  const html = template
    .replaceAll('{{NAME}}', name)
    .replaceAll('{{DESC}}', desc)
    .replaceAll('{{SECTION}}', SECTION_LABELS[cat])
    .replaceAll('{{ICON_SVG}}', ICONS[icon]);
  writeFileSync(`tools/${id}.html`, html);
  console.log('wrote tools/' + id + '.html');
}
console.log('Done:', TOOLS.length, 'tool pages');
