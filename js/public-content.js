/* Sustituye los bloques de eventos y webinars por registros públicos de Supabase.
   Si la conexión aún no está configurada, el sitio conserva su contenido JSON local. */
(function () {
  'use strict';
  if (!window.PES_SUPABASE_CONFIGURED || !window.PES?.client) return;
  const esc = window.PES.esc;
  const safeDate = (v) => v ? new Date(`${v}T00:00:00`).toLocaleDateString('es-PE', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  async function events() {
    const node = document.querySelector('#eventos-grid'); if (!node) return;
    const { data, error } = await window.PES.client.from('events').select('title,description,event_date,registration_url,flyer_url').eq('is_published', true).order('event_date', { ascending: true }).limit(4);
    if (error || !data?.length) return;
    node.innerHTML = data.map(e => `<article class="card">${e.flyer_url ? `<img src="${esc(e.flyer_url)}" alt="${esc(e.title)}" loading="lazy">` : ''}<div class="card-body"><span class="fecha">${esc(safeDate(e.event_date))}</span><h3>${esc(e.title)}</h3>${e.description ? `<p>${esc(e.description)}</p>` : ''}${e.registration_url ? `<div class="acciones"><a class="btn btn-azul" href="${esc(e.registration_url)}" target="_blank" rel="noopener">Inscribirme</a></div>` : ''}</div></article>`).join('');
  }
  async function webinars() {
    const node = document.querySelector('#videos-grid'); if (!node) return;
    const { data, error } = await window.PES.client.from('webinars').select('title,youtube_id,description').eq('is_published', true).order('created_at', { ascending: false }).limit(6);
    if (error || !data?.length) return;
    node.innerHTML = data.map(v => `<article class="webinar-card"><div class="webinar-frame"><iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(v.youtube_id)}" title="${esc(v.title)}" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe></div><div class="webinar-text"><h3>${esc(v.title)}</h3>${v.description ? `<p>${esc(v.description)}</p>` : ''}<a class="card-link" href="https://www.youtube.com/watch?v=${encodeURIComponent(v.youtube_id)}" target="_blank" rel="noopener">Abrir en YouTube →</a></div></article>`).join('');
  }
  events(); webinars();

  async function siteContent() {
    const targets = {
      news: '#noticias-grid', courses: '#cursos-grid', projects: '#proyectos-grid',
      team: '#equipo-grid', gallery: '#galeria-grid', partners: '#aliados-grid',
      achievements: '#logros-grid', resources: '#recursos-grid'
    };
    const { data, error } = await window.PES.client.from('site_content')
      .select('section,content,sort_order').eq('is_published', true)
      .in('section', Object.keys(targets)).order('sort_order', { ascending: true });
    if (error || !data?.length) return;
    const safeLink = (v) => { try { const u = new URL(v, location.href); return ['http:','https:'].includes(u.protocol) ? u.href : ''; } catch (_) { return ''; } };
    const img = (url, alt) => url ? `<img src="${esc(url)}" alt="${esc(alt || '')}" loading="lazy">` : '';
    const link = (url, label='Ver más') => safeLink(url) ? `<a class="card-link" href="${esc(safeLink(url))}" target="_blank" rel="noopener">${esc(label)} →</a>` : '';
    const render = (section, c) => {
      if (section === 'news') return `<article class="card">${img(c.imagen,c.titulo)}<div class="card-body"><span class="fecha">${esc(safeDate(c.fecha))}</span><h3>${esc(c.titulo||'')}</h3><p>${esc(c.resumen||'')}</p><div class="acciones">${link(c.enlace)}${link(c.pdf,'Ver PDF')}</div></div></article>`;
      if (section === 'courses') return `<article class="card">${img(c.poster,c.titulo)}<div class="card-body"><h3>${esc(c.titulo||'')}</h3><span class="meta">${esc(c.instructor||'')}</span><p>${esc(c.descripcion||'')}</p><div class="acciones">${(c.sesiones||[]).filter(x=>/^[\w-]{6,15}$/.test(x.video||'')).map(x=>`<a class="chip" href="https://www.youtube.com/watch?v=${esc(x.video)}" target="_blank" rel="noopener">▶ ${esc(x.nombre||'Sesión')}</a>`).join('')}${(c.documentos||[]).map(x=>link(x.pdf,x.nombre||'PDF')).join('')}</div></div></article>`;
      if (section === 'projects') return `<article class="card">${img(c.imagen,c.titulo)}<div class="card-body"><span class="fecha">${esc(c.estado||'')}</span><h3>${esc(c.titulo||'')}</h3><span class="meta">${esc(c.integrantes||'')}</span><p>${esc(c.resumen||'')}</p><div class="acciones">${link(c.enlace)}${link(c.pdf,'Ver PDF')}</div></div></article>`;
      if (section === 'team') return `<article class="card persona">${c.foto?img(c.foto,c.nombre):'<div class="avatar" aria-hidden="true">P</div>'}<div class="card-body"><h3>${esc(c.nombre||'')}</h3><span class="cargo">${esc(c.cargo||'')}</span><span class="meta">${esc(c.periodo||'')}</span>${link(c.linkedin,'LinkedIn')}</div></article>`;
      if (section === 'gallery') return `<button type="button" class="foto" data-foto="${esc(c.imagen||'')}" data-pie="${esc(c.pie||'')}" aria-label="Ampliar fotografía"><img src="${esc(c.imagen||'')}" alt="${esc(c.pie||'')}" loading="lazy"></button>`;
      if (section === 'partners') return safeLink(c.url) ? `<a class="aliado" href="${esc(safeLink(c.url))}" target="_blank" rel="noopener">${c.logo?img(c.logo,c.nombre):esc(c.nombre||'')}</a>` : `<div class="aliado">${c.logo?img(c.logo,c.nombre):esc(c.nombre||'')}</div>`;
      if (section === 'achievements') return `<li><span class="anio">${esc(c.anio||'')}</span><h3>${esc(c.titulo||'')}</h3><p>${esc(c.descripcion||'')}</p></li>`;
      if (section === 'resources') return `<div class="recursos-grupo"><h3>${esc(c.categoria||'General')}</h3><ul><li class="recurso"><span>${esc(c.nombre||'')}</span><span>${link(c.pdf,'PDF')}${link(c.enlace,'Abrir')}</span></li></ul></div>`;
      return '';
    };
    for (const [section, selector] of Object.entries(targets)) {
      const node = document.querySelector(selector);
      if (!node) continue;
      const rows = data.filter(row => row.section === section);
      if (!rows.length) continue;
      node.innerHTML = section === 'achievements' ? `<ol class="linea">${rows.map(r=>render(section,r.content||{})).join('')}</ol>`
        : rows.map(r=>render(section,r.content||{})).join('');
    }
  }
  siteContent();
})();
