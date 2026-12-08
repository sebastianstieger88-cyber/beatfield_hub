// First-page previews are rendered locally. No PDF or signed URL goes to a
// thumbnail service; the small image cache exists only in this browser session.
export function createSpecialThumbnails({getUrl, getVersion, getScope}) {
  let pdfLibrary, observer, active = 0, queue = [], scope = null, generation = 0;
  const cache = new Map(), pending = new Map();
  async function library() {
    if (!pdfLibrary) pdfLibrary = import('../vendor/pdfjs/pdf.mjs').then(pdf => {
      pdf.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdfjs/pdf.worker.mjs',import.meta.url).href;
      return pdf;
    }).catch(error => { pdfLibrary = null; throw error; });
    return pdfLibrary;
  }
  function clear() {
    generation++;
    observer?.disconnect();
    cache.clear(); pending.clear(); queue = [];
  }
  async function render(id, token) {
    const pdf = await library();
    const url = await getUrl(id);
    if (token !== generation) throw new Error('Preview scope changed');
    const loading = pdf.getDocument({url,isEvalSupported:false,useSystemFonts:true});
    const timeout = setTimeout(() => { loading.destroy().catch(()=>{}); },20000);
    try {
      const document = await loading.promise;
      const page = await document.getPage(1);
      const initial = page.getViewport({scale:1});
      const viewport = page.getViewport({scale:Math.min(500/initial.width,650/initial.height)});
      const canvas = globalThis.document.createElement('canvas');
      canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
      await page.render({canvasContext:canvas.getContext('2d',{alpha:false}),viewport,background:'#ffffff'}).promise;
      return canvas.toDataURL('image/jpeg',.84);
    } finally {
      clearTimeout(timeout);
      await loading.destroy();
    }
  }
  function paint(button, source) {
    let image = button.querySelector('img');
    if (!image) {
      image = globalThis.document.createElement('img');
      image.alt = ''; image.decoding = 'async';
      button.prepend(image);
    }
    image.src = source;
    button.classList.add('has-pdf-thumbnail');
    button.querySelector('span').textContent = 'PDF öffnen';
    button.removeAttribute('aria-busy');
  }
  async function load({button,id,key,token}) {
    if (!button.isConnected || token !== generation) return;
    button.setAttribute('aria-busy','true');
    try {
      if (!pending.has(key)) pending.set(key,render(id,token).then(source => {
        if (token === generation) {
          cache.set(key,source);
          while (cache.size > 40) cache.delete(cache.keys().next().value);
        }
        return source;
      }).finally(()=>{ if(token === generation) pending.delete(key); }));
      const source = await pending.get(key);
      if (button.isConnected && token === generation) paint(button,source);
    } catch {
      if (button.isConnected && token === generation) {
        button.removeAttribute('aria-busy');
        button.querySelector('span').textContent = 'PDF öffnen · Miniatur nicht verfügbar';
      }
    }
  }
  function drain() {
    while (active < 2 && queue.length) {
      const item = queue.shift(); active++;
      load(item).finally(()=>{ active--; drain(); });
    }
  }
  function mount(container) {
    const nextScope = getScope();
    if (nextScope !== scope) { clear(); scope = nextScope; }
    observer?.disconnect(); queue = [];
    if (!scope || !container) return;
    const enqueue = button => {
      const id = button.dataset.specialTilePreview;
      queue.push({button,id,key:`${scope}:${id}:${getVersion(id)}`,token:generation}); drain();
    };
    if (typeof IntersectionObserver !== 'undefined') observer = new IntersectionObserver(entries => {
      entries.filter(entry=>entry.isIntersecting).forEach(entry=>{ observer.unobserve(entry.target); enqueue(entry.target); });
    },{rootMargin:'200px'});
    container.querySelectorAll('[data-special-tile-preview]').forEach(button => {
      const id = button.dataset.specialTilePreview;
      const source = cache.get(`${scope}:${id}:${getVersion(id)}`);
      if (source) paint(button,source);
      else if (observer) observer.observe(button);
      else enqueue(button);
    });
  }
  return {mount,clear};
}
