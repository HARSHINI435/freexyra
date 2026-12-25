/* FreeXyra — shared shell (header, footer, search, reveal animations) */

function renderHeader() {
  const header = document.createElement('header');
  header.className = 'site-header';
  const isRoot = document.body.dataset.root === '1';
  const logoHref = isRoot ? 'index.html' : '../index.html';
  const navLinks = [
    ['Home', logoHref],
    ['Image Tools', `${logoHref}#image-tools`],
    ['Video Tools', `${logoHref}#video-tools`],
    ['PDF Tools', `${logoHref}#pdf-tools`],
    ['QR Generator', `${logoHref}#utility-tools`],
    ['About', '/about.html'],
  ];
  header.innerHTML = `
  <div class="container header-inner">
    <a class="logo" href="${logoHref}" aria-label="FreeXyra home">
      <svg width="30" height="30" viewBox="0 0 64 64" aria-hidden="true">
        <rect width="64" height="64" rx="14" fill="#B21F35"/>
        <path d="M20 18h22M20 18v28M20 32h16" stroke="#FFF6E9" stroke-width="7" stroke-linecap="round" fill="none"/>
      </svg>
      <span>Free<em>Xyra</em></span>
    </a>
    <nav class="main-nav" id="mainNav" aria-label="Main navigation">
      ${navLinks.map(([label, href]) => `<a href="${href}">${label}</a>`).join('')}
    </nav>
    <div class="header-cta">
      <button type="button" class="theme-toggle" id="themeToggle" role="switch" aria-label="Dark mode">
        <span class="knob">
          <svg class="sun" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.500-1.500M17.500 6.500 19 5"/></svg>
          <svg class="moon" width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/></svg>
        </span>
      </button>
      <a class="btn btn-primary" href="${logoHref}#image-tools" style="padding:11px 22px;font-size:14px;">Explore Tools</a>
      <button class="nav-toggle" id="navToggle" aria-label="Toggle menu" aria-expanded="false">
        <span></span><span></span><span></span>
      </button>
    </div>
  </div>`;
  document.body.prepend(header);

  const toggle = header.querySelector('#navToggle');
  const nav = header.querySelector('#mainNav');
  toggle.addEventListener('click', () => {
    const open = nav.classList.toggle('open');
    toggle.classList.toggle('open', open);
    toggle.setAttribute('aria-expanded', String(open));
  });
  const closeMenu = () => {
    nav.classList.remove('open');
    toggle.classList.remove('open');
    toggle.setAttribute('aria-expanded', 'false');
  };
  nav.addEventListener('click', (e) => {
    if (e.target.closest('a')) closeMenu();
  });
  document.addEventListener('click', (e) => {
    if (!header.contains(e.target)) closeMenu();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeMenu();
  });

  const themeBtn = header.querySelector('#themeToggle');
  const root = document.documentElement;
  themeBtn.setAttribute('aria-checked', String(root.dataset.theme === 'dark'));
  themeBtn.addEventListener('click', () => {
    const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    root.dataset.theme = next;
    themeBtn.setAttribute('aria-checked', String(next === 'dark'));
    try { localStorage.setItem('freexyra-theme', next); } catch (e) {}
  });
  window.addEventListener('scroll', () => {
    header.classList.toggle('scrolled', window.scrollY > 8);
  }, { passive: true });

  // Mark active section link on scroll (homepage)
  const sections = [...document.querySelectorAll('section[id]')];
  if (sections.length) {
    const links = [...nav.querySelectorAll('a')];
    const map = { 'image-tools': 'Image Tools', 'video-tools': 'Video Tools', 'pdf-tools': 'PDF Tools', 'utility-tools': 'QR Generator' };
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const label = map[entry.target.id];
        links.forEach((a) => a.classList.toggle('active', label === a.textContent));
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    sections.forEach((s) => observer.observe(s));
  }
}

function renderFooter() {
  const root = document.body.dataset.root === '1' ? '' : '../';
  const footer = document.createElement('footer');
  footer.className = 'site-footer';
  footer.innerHTML = `
  <div class="container">
    <div class="footer-grid">
      <div class="footer-brand">
        <a class="logo" href="${root}index.html">
          <svg width="30" height="30" viewBox="0 0 64 64" aria-hidden="true">
            <rect width="64" height="64" rx="14" fill="#B21F35"/>
            <path d="M20 18h22M20 18v28M20 32h16" stroke="#FFF6E9" stroke-width="7" stroke-linecap="round" fill="none"/>
          </svg>
          <span>Free<em>Xyra</em></span>
        </a>
        <p>A free creative toolkit for images, videos and documents. Files are processed on your device, never on our servers.</p>
      </div>
      <div class="footer-col">
        <h4>Company</h4>
        <a href="${root}about.html">About</a>
        <a href="${root}pages/contact.html">Contact</a>
        <a href="${root}pages/privacy-policy.html">Privacy Policy</a>
        <a href="${root}pages/terms.html">Terms of Service</a>
        <a class="footer-mail" href="mailto:harshinichan562@gmail.com">harshinichan562@gmail.com</a>
      </div>
      <div class="footer-col">
        <h4>Tools</h4>
        <a href="${root}tools/image-compressor.html">Image Compressor</a>
        <a href="${root}tools/image-cropper.html">Image Cropper</a>
        <a href="${root}tools/pdf-merger.html">PDF Merger</a>
        <a href="${root}tools/qr-generator.html">QR Generator</a>
      </div>
      <div class="footer-col">
        <h4>Popular</h4>
        <a href="${root}tools/image-watermark-remover.html">Image Watermark Remover</a>
        <a href="${root}tools/video-to-mp3.html">Video to MP3</a>
        <a href="${root}tools/background-remover.html">Background Remover</a>
        <a href="${root}tools/pdf-to-word.html">PDF to Word</a>
      </div>
    </div>
    <div class="footer-bottom">
      <span>© ${new Date().getFullYear()} FreeXyra. All rights reserved.</span>
      <span>Private by design — your files stay with you.</span>
    </div>
  </div>`;
  document.body.append(footer);
}

function initSearch() {
  const input = document.getElementById('toolSearch');
  const panel = document.getElementById('searchResults');
  if (!input || !panel) return;
  if (window.matchMedia('(max-width: 640px)').matches) input.placeholder = 'Search tools';
  const linkBase = document.body.dataset.root === '1' ? 'tools/' : '../tools/';

  const show = (items, query) => {
    if (!query.trim()) { panel.classList.remove('open'); return; }
    panel.innerHTML = items.length
      ? items.map((t) => `<a href="${linkBase}${t.id}.html"><span>${t.name}</span><small>${t.desc}</small></a>`).join('')
      : '<div class="no-result">No tools match your search. Try "watermark", "PDF" or "video".</div>';
    panel.classList.add('open');
  };

  input.addEventListener('input', () => {
    const q = input.value.trim().toLowerCase();
    const items = window.FREEXYRA_TOOLS.filter((t) => (t.name + ' ' + t.desc + ' ' + t.cat).toLowerCase().includes(q));
    show(items, q);
  });
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.search-wrap')) panel.classList.remove('open');
  });
}

function initReveal() {
  const els = document.querySelectorAll('.reveal');
  if (!('IntersectionObserver' in window)) {
    els.forEach((el) => el.classList.add('visible'));
    return;
  }
  const io = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('visible');
        io.unobserve(entry.target);
      }
    });
  }, { threshold: 0.12 });
  els.forEach((el) => io.observe(el));
}

document.addEventListener('DOMContentLoaded', () => {
  renderHeader();
  renderFooter();
  initSearch();
  initReveal();
});
