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
})();
