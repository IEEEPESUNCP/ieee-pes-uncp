/* Núcleo reutilizable para webs estáticas de capítulos IEEE.
 * Funciones genéricas: escape de HTML, fechas, carga de JSON,
 * renderizado de secciones, enlaces, modal de PDF y diagrama navegable.
 * No contiene contenido de ningún capítulo. */
(function () {
  'use strict';

  const esc = (v) => String(v ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  function formatearFecha(iso, locale = 'es') {
    if (!iso) return '';
    const d = new Date(iso + 'T00:00:00');
    if (isNaN(d)) return iso;
    return d.toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' });
  }

  function enlaces(item, clase = 'card-link') {
    const lista = Array.isArray(item.enlaces) && item.enlaces.length
      ? item.enlaces
      : (item.enlace ? [{ nombre: 'Ver más', url: item.enlace }] : []);
    return lista.filter((l) => l && l.url).map((l) =>
      `<a class="${clase}" href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.nombre || 'Ver más')} →</a>`
    ).join('');
  }

  function botonPdf(ruta, titulo, texto = 'Ver PDF') {
    return `<button type="button" class="pdf-btn" data-pdf="${esc(ruta)}" data-pdf-title="${esc(titulo)}">${esc(texto)}</button>`;
  }

  function resolverPdf(url) {
    const m = url.match(/\/file\/d\/([^/]+)/) || url.match(/[?&]id=([^&]+)/);
    if (m) {
      return {
        preview: `https://drive.google.com/file/d/${m[1]}/preview`,
        download: `https://drive.google.com/uc?export=download&id=${m[1]}`,
      };
    }
    return { preview: url, download: url };
  }

  // Requiere en el HTML: #pdf-modal, #pdf-modal-frame, #pdf-modal-download, #pdf-modal-title
  function iniciarModalPdf() {
    const modal = document.getElementById('pdf-modal');
    if (!modal) return;
    const frame = document.getElementById('pdf-modal-frame');
    const descarga = document.getElementById('pdf-modal-download');
    const titulo = document.getElementById('pdf-modal-title');

    const cerrar = () => { modal.hidden = true; frame.src = ''; };

    document.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-pdf]');
      if (btn) {
        const { preview, download } = resolverPdf(btn.dataset.pdf);
        frame.src = preview;
        descarga.href = download;
        titulo.textContent = btn.dataset.pdfTitle || 'Documento';
        modal.hidden = false;
        return;
      }
      if (e.target.closest('[data-close-modal]')) cerrar();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !modal.hidden) cerrar();
    });
  }

  // Elementos <g class="feeder"> con data-target, data-href y data-external
  function iniciarDiagrama(selector = '.feeder') {
    document.querySelectorAll(selector).forEach((el) => {
      const target = el.getAttribute('data-target');
      const href = el.getAttribute('data-href');
      const externo = el.getAttribute('data-external') === 'true';
      el.setAttribute('tabindex', '0');
      el.setAttribute('role', 'link');
      const ir = () => {
        if (target) document.querySelector(target)?.scrollIntoView({ behavior: 'smooth' });
        else if (href && externo) window.open(href, '_blank', 'noopener');
        else if (href) window.location.href = href;
      };
      el.addEventListener('click', ir);
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ir(); }
      });
    });
  }

  async function renderSeccion({ ruta, contenedor, plantilla, limite, ordenarPorFecha = false,
    vacio = 'Aún no hay contenido.', ocultarSiVacio = false, filtro }) {
    const grid = document.querySelector(contenedor);
    if (!grid) return;
    try {
      const r = await fetch(ruta, { cache: 'no-cache' });
      if (!r.ok) throw new Error(r.status);
      let items = await r.json();
      if (filtro) items = items.filter(filtro);
      if (ordenarPorFecha) items = [...items].sort((a, b) => new Date(b.fecha) - new Date(a.fecha));
      if (limite) items = items.slice(0, limite);
      if (!items.length) {
        grid.innerHTML = ocultarSiVacio ? '' : `<p class="msg">${esc(vacio)}</p>`;
        return;
      }
      grid.innerHTML = items.map(plantilla).join('');
    } catch (err) {
      grid.innerHTML = `<p class="msg">No se pudo cargar ${esc(ruta)}.</p>`;
    }
  }

  window.Nucleo = { esc, formatearFecha, enlaces, botonPdf, resolverPdf,
    iniciarModalPdf, iniciarDiagrama, renderSeccion };

  document.addEventListener('DOMContentLoaded', () => {
    iniciarModalPdf();
    iniciarDiagrama();
  });
})();
