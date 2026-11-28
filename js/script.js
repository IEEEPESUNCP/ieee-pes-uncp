/* IEEE PES UNCP — lógica del sitio. Usa las funciones de nucleo.js.
 * Cada render comprueba si su contenedor existe, así sirve a todas las páginas. */
(function () {
  'use strict';
  const N = window.Nucleo;
  const esc = N.esc;

  // Solo se aceptan enlaces http(s) o rutas relativas (bloquea "javascript:" y similares).
  const seguro = (u) => {
    u = String(u || '').trim();
    return (/^https?:\/\//i.test(u) || /^[^:\s]+$/.test(u)) ? u : '';
  };
  const idYoutube = (v) => (/^[\w-]{6,15}$/.test(String(v || '')) ? v : '');

  const enlaces = (item) => {
    const lista = Array.isArray(item.enlaces) && item.enlaces.length
      ? item.enlaces : (item.enlace ? [{ nombre: 'Ver más', url: item.enlace }] : []);
    return lista.filter((l) => l && seguro(l.url)).map((l) =>
      `<a class="card-link" href="${esc(seguro(l.url))}" target="_blank" rel="noopener">${esc(l.nombre || 'Ver más')} →</a>`
    ).join('');
  };
  const img = (src, alt) => (src ? `<img src="${esc(src)}" alt="${esc(alt)}" loading="lazy">` : '');
  const inicial = (t) => esc(String(t || '?').trim().charAt(0).toUpperCase());

  // ----- Menú móvil -----
  const toggle = document.querySelector('.nav-toggle');
  const nav = document.getElementById('nav');
  if (toggle && nav) {
    toggle.addEventListener('click', () => {
      const abierto = nav.classList.toggle('abierto');
      toggle.setAttribute('aria-expanded', String(abierto));
    });
    nav.addEventListener('click', (e) => {
      if (e.target.closest('a')) { nav.classList.remove('abierto'); toggle.setAttribute('aria-expanded', 'false'); }
    });
  }
  const anio = document.getElementById('anio');
  if (anio) anio.textContent = new Date().getFullYear();

  // ----- Plantillas -----
  const tEvento = (e) => `
    <article class="card">
      ${img(e.imagen, e.titulo)}
      <div class="card-body">
        <span class="fecha">${esc(e.estado || N.formatearFecha(e.fecha))}</span>
        <h3>${esc(e.titulo)}</h3>
        ${e.descripcion ? `<p>${esc(e.descripcion)}</p>` : ''}
        <div class="acciones">${enlaces(e)}${e.pdf ? N.botonPdf(e.pdf, e.titulo) : ''}</div>
      </div>
    </article>`;

  const tNoticia = (n) => `
    <article class="card">
      ${img(n.imagen, n.titulo)}
      <div class="card-body">
        <span class="fecha">${esc(N.formatearFecha(n.fecha))}</span>
        <h3>${esc(n.titulo)}</h3>
        ${n.resumen ? `<p>${esc(n.resumen)}</p>` : ''}
        <div class="acciones">${enlaces(n)}${n.pdf ? N.botonPdf(n.pdf, n.titulo) : ''}</div>
      </div>
    </article>`;

  const tCurso = (c) => {
    const ses = (c.sesiones || []).filter((s) => idYoutube(s.video)).map((s) =>
      `<a class="chip" href="https://www.youtube.com/watch?v=${esc(s.video)}" target="_blank" rel="noopener">▶ ${esc(s.nombre || 'Sesión')}</a>`).join('');
    const docs = (c.documentos || []).filter((d) => d.pdf).map((d) => N.botonPdf(d.pdf, d.nombre || c.titulo, d.nombre || 'PDF')).join('');
    return `
    <article class="card">
      ${img(c.poster, c.titulo)}
      <div class="card-body">
        <h3>${esc(c.titulo)}</h3>
        ${c.instructor ? `<span class="meta">${esc(c.instructor)}</span>` : ''}
        ${c.descripcion ? `<p>${esc(c.descripcion)}</p>` : ''}
        <div class="acciones">${ses}${docs}</div>
      </div>
    </article>`;
  };

  const tVideo = (v) => idYoutube(v.id) ? `
    <a class="video" href="https://www.youtube.com/watch?v=${esc(v.id)}" target="_blank" rel="noopener" aria-label="Ver en YouTube: ${esc(v.titulo)}">
      <img src="https://i.ytimg.com/vi/${esc(v.id)}/hqdefault.jpg" alt="" loading="lazy"><span>${esc(v.titulo)}</span>
    </a>` : '';

  const tProyecto = (p) => `
    <article class="card">
      ${img(p.imagen, p.titulo)}
      <div class="card-body">
        ${p.estado ? `<span class="fecha">${esc(p.estado)}</span>` : ''}
        <h3>${esc(p.titulo)}</h3>
        ${p.integrantes ? `<span class="meta">${esc(p.integrantes)}</span>` : ''}
        ${p.resumen ? `<p>${esc(p.resumen)}</p>` : ''}
        <div class="acciones">${enlaces(p)}${p.pdf ? N.botonPdf(p.pdf, p.titulo) : ''}</div>
      </div>
    </article>`;

  const tPersona = (p) => `
    <article class="card persona">
      ${p.foto ? img(p.foto, p.nombre) : `<div class="avatar" aria-hidden="true">${inicial(p.nombre)}</div>`}
      <div class="card-body">
        <h3>${esc(p.nombre)}</h3>
        ${p.cargo ? `<span class="cargo">${esc(p.cargo)}</span>` : ''}
        ${p.periodo ? `<span class="meta">${esc(p.periodo)}</span>` : ''}
        ${seguro(p.linkedin) ? `<a class="card-link" href="${esc(seguro(p.linkedin))}" target="_blank" rel="noopener">LinkedIn →</a>` : ''}
      </div>
    </article>`;

  const tLogro = (l) => `
    <li>
      <span class="anio">${esc(l.anio)}</span>
      <h3>${esc(l.titulo)}</h3>
      ${l.descripcion ? `<p>${esc(l.descripcion)}</p>` : ''}
    </li>`;

  const tAliado = (a) => {
    const contenido = a.logo ? `<img src="${esc(a.logo)}" alt="${esc(a.nombre)}" loading="lazy">` : esc(a.nombre);
    return seguro(a.url)
      ? `<a class="aliado" href="${esc(seguro(a.url))}" target="_blank" rel="noopener">${contenido}</a>`
      : `<div class="aliado">${contenido}</div>`;
  };

  const tFoto = (f) => `
    <button type="button" class="foto" data-foto="${esc(f.imagen)}" data-pie="${esc(f.pie || '')}" aria-label="Ampliar: ${esc(f.pie || 'foto')}">
      <img src="${esc(f.imagen)}" alt="${esc(f.pie || 'Foto del capítulo')}" loading="lazy">
    </button>`;

  // ----- Renders -----
  N.renderSeccion({ ruta: 'data/eventos.json', contenedor: '#eventos-grid', limite: 4, ordenarPorFecha: true,
    vacio: 'Aún no hay eventos publicados. ¡Síguenos en redes para enterarte primero!', plantilla: tEvento });
  N.renderSeccion({ ruta: 'data/noticias.json', contenedor: '#noticias-grid', limite: 3, ordenarPorFecha: true,
    vacio: 'Aún no hay noticias publicadas.', plantilla: tNoticia });
  N.renderSeccion({ ruta: 'data/cursos.json', contenedor: '#cursos-grid', limite: 3,
    vacio: 'Aún no hay cursos publicados.', plantilla: tCurso });
  N.renderSeccion({ ruta: 'data/cursos.json', contenedor: '#cursos-all',
    vacio: 'Aún no hay cursos publicados.', plantilla: tCurso });
  N.renderSeccion({ ruta: 'data/videos.json', contenedor: '#videos-grid', limite: 6,
    vacio: 'Pronto subiremos videos. Mientras tanto, visita nuestro canal de YouTube.', plantilla: tVideo });
  N.renderSeccion({ ruta: 'data/proyectos.json', contenedor: '#proyectos-grid',
    vacio: 'Estamos preparando nuestros proyectos. ¡Vuelve pronto!', plantilla: tProyecto });
  N.renderSeccion({ ruta: 'data/galeria.json', contenedor: '#galeria-grid',
    vacio: 'Pronto compartiremos fotos de nuestras actividades.', plantilla: tFoto });
  N.renderSeccion({ ruta: 'data/equipo.json', contenedor: '#equipo-grid', limite: 4,
    vacio: 'Pronto presentaremos a nuestra junta directiva.', plantilla: tPersona });
  N.renderSeccion({ ruta: 'data/equipo.json', contenedor: '#equipo-all',
    vacio: 'Pronto presentaremos a nuestra junta directiva.', plantilla: tPersona });
  N.renderSeccion({ ruta: 'data/aliados.json', contenedor: '#aliados-grid',
    vacio: 'Si quieres ser nuestro aliado, escríbenos por redes.', plantilla: tAliado });

  // Logros: línea de tiempo
  const logros = document.getElementById('logros-grid');
  if (logros) {
    fetch('data/logros.json', { cache: 'no-cache' }).then((r) => r.json()).then((items) => {
      logros.innerHTML = items.length
        ? `<ol class="linea">${items.map(tLogro).join('')}</ol>`
        : '<p class="msg">Aquí irán nuestros logros y reconocimientos.</p>';
    }).catch(() => { logros.innerHTML = '<p class="msg">No se pudo cargar data/logros.json.</p>'; });
  }

  // Recursos agrupados por categoría
  const recursos = document.getElementById('recursos-grid');
  if (recursos) {
    fetch('data/recursos.json', { cache: 'no-cache' }).then((r) => r.json()).then((items) => {
      if (!items.length) { recursos.innerHTML = '<p class="msg">Aún no hay recursos publicados.</p>'; return; }
      const grupos = {};
      items.forEach((i) => { (grupos[i.categoria || 'General'] = grupos[i.categoria || 'General'] || []).push(i); });
      recursos.innerHTML = Object.entries(grupos).map(([cat, lista]) => `
        <div class="recursos-grupo"><h3>${esc(cat)}</h3><ul>${lista.map((r) => `
          <li class="recurso"><span>${esc(r.nombre)}</span>
          <span>${r.pdf ? N.botonPdf(r.pdf, r.nombre) : ''}${seguro(r.enlace) ? `<a class="chip" href="${esc(seguro(r.enlace))}" target="_blank" rel="noopener">Abrir</a>` : ''}</span></li>`).join('')}
        </ul></div>`).join('');
    }).catch(() => { recursos.innerHTML = '<p class="msg">No se pudo cargar data/recursos.json.</p>'; });
  }

  // Galería: ampliar foto
  const galeria = document.getElementById('galeria-grid');
  if (galeria) {
    const lb = document.createElement('div');
    lb.id = 'lightbox'; lb.hidden = true; lb.setAttribute('role', 'dialog'); lb.setAttribute('aria-modal', 'true');
    lb.innerHTML = '<button type="button" class="chip" data-cerrar>Cerrar ✕</button><figure><img alt=""><figcaption></figcaption></figure>';
    document.body.appendChild(lb);
    const im = lb.querySelector('img'), cap = lb.querySelector('figcaption');
    const cerrar = () => { lb.hidden = true; };
    galeria.addEventListener('click', (e) => {
      const b = e.target.closest('[data-foto]'); if (!b) return;
      im.src = b.dataset.foto; im.alt = b.dataset.pie; cap.textContent = b.dataset.pie; lb.hidden = false;
      lb.querySelector('button').focus();
    });
    lb.addEventListener('click', (e) => { if (e.target === lb || e.target.closest('[data-cerrar]')) cerrar(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !lb.hidden) cerrar(); });
  }
})();
