/* The help panel.
   The guide itself lives in help-content.js; this file puts it into the
   panel, builds a table of contents out of its headings, keeps the table of
   contents in step with the scrolling and wires the buttons that open the
   guide from anywhere in the app. */

function initHelpPanel() {
  const body = document.getElementById('helpBody');
  if (!body) return;
  const html = typeof window.CREATEPPT_HELP === 'string' ? window.CREATEPPT_HELP : '';
  body.innerHTML = html;
  renderHelpToc(body, document.getElementById('helpToc'));
  watchHelpSections(body);
}

function renderHelpToc(body, toc) {
  if (!body || !toc) return;
  const sections = Array.from(body.querySelectorAll('.help-section'));
  toc.innerHTML = '';
  const title = document.createElement('span');
  title.className = 'help-toc-title';
  title.textContent = '目录';
  toc.appendChild(title);
  sections.forEach((section, index) => {
    const heading = section.querySelector('h3');
    const label = heading ? heading.textContent.trim() : `第 ${index + 1} 节`;
    const id = `help-section-${index}`;
    section.id = id;
    const link = document.createElement('a');
    link.className = 'help-toc-link';
    link.href = `#${id}`;
    link.textContent = label;
    link.addEventListener('click', (event) => {
      event.preventDefault();
      scrollHelpTo(section);
    });
    toc.appendChild(link);
  });
}

// Marks the table of contents entry of the section that is on screen.
function watchHelpSections(body) {
  const toc = document.getElementById('helpToc');
  const panel = document.getElementById('helpPanel');
  const container = panel ? panel.querySelector('.settings-container') : null;
  if (!toc || !body || !container || typeof IntersectionObserver !== 'function') return;
  const links = new Map();
  for (const link of toc.querySelectorAll('.help-toc-link')) {
    links.set(link.getAttribute('href').slice(1), link);
  }
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const link = links.get(entry.target.id);
      if (!link) continue;
      for (const other of links.values()) other.classList.remove('active');
      link.classList.add('active');
    }
  }, { root: container, rootMargin: '-8% 0px -72% 0px', threshold: 0 });
  for (const section of body.querySelectorAll('.help-section')) observer.observe(section);
}

// The scroll container of the help panel.
function helpScrollContainer() {
  const panel = document.getElementById('helpPanel');
  return panel ? panel.querySelector('.settings-container') : null;
}

// Scrolls the panel to a section.
//
// The browser's own smooth scrolling is driven by the compositor, and a
// window that is not on screen produces no frames: the scroll would simply
// never start. This one is driven by timers, so it works in both cases.
function scrollHelpTo(section) {
  const container = helpScrollContainer();
  if (!container || !section) return;
  const containerTop = container.getBoundingClientRect().top;
  const target = container.scrollTop + (section.getBoundingClientRect().top - containerTop);
  const max = Math.max(0, container.scrollHeight - container.clientHeight);
  const end = Math.min(max, Math.max(0, target));
  const start = container.scrollTop;
  const distance = end - start;
  if (Math.abs(distance) < 2) return;
  const duration = Math.min(420, 120 + Math.abs(distance) * 0.25);
  const startedAt = Date.now();
  const step = () => {
    const progress = Math.min(1, (Date.now() - startedAt) / duration);
    const eased = 1 - Math.pow(1 - progress, 3);
    container.scrollTop = start + distance * eased;
    if (progress < 1) setTimeout(step, 16);
  };
  step();
}

// Opens the guide. With a section label it jumps straight to that section,
// which is how the editor's help button points at the part that matters.
function openHelpPanel(sectionLabel) {
  const link = document.querySelector('#mainTabs a[href="#helpPanel"]');
  if (!link) {
    logWarn('帮助面板入口缺失');
    return;
  }
  window.bootstrap.Tab.getOrCreateInstance(link).show();
  const container = helpScrollContainer();
  if (!sectionLabel) {
    if (container) container.scrollTop = 0;
    return;
  }
  const sections = Array.from(document.querySelectorAll('#helpBody .help-section'));
  const target = sections.find((section) => {
    const heading = section.querySelector('h3');
    return heading && heading.textContent.trim() === sectionLabel;
  });
  if (!target) {
    logWarn('帮助面板里找不到章节:', sectionLabel);
    return;
  }
  // The panel is only laid out once the tab became visible.
  setTimeout(() => scrollHelpTo(target), 0);
}

// Every "help" trigger carries the section it should open.
document.addEventListener('click', (event) => {
  const trigger = event.target.closest('[data-open-help]');
  if (!trigger) return;
  event.preventDefault();
  openHelpPanel(trigger.dataset.openHelp || '');
});

initHelpPanel();
