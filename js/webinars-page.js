(function () {
  'use strict';
  const node = document.querySelector('#webinars-all'); if (!node) return;
  const P = window.PES;
  const esc = P.esc;
  async function load() {
    if (!window.PES_SUPABASE_CONFIGURED || !P?.client) {
      node.innerHTML = '<p class="msg">La videoteca ampliada estará disponible cuando se conecte el portal. Mientras tanto, visita <a href="https://www.youtube.com/@IEEEPESUNCP" target="_blank" rel="noopener">nuestro canal de YouTube</a>.</p>';
      return;
    }
    const { data, error } = await P.client.from('webinars').select('title,youtube_id,description,created_at').eq('is_published', true).order('created_at', { ascending: false });
    if (error) { node.innerHTML = '<p class="msg">No se pudo cargar la videoteca en este momento.</p>'; return; }
    if (!data.length) { node.innerHTML = '<p class="msg">Pronto publicaremos nuestras grabaciones.</p>'; return; }
    node.innerHTML = data.map(v => `<article class="webinar-card webinar-light"><div class="webinar-frame"><iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(v.youtube_id)}" title="${esc(v.title)}" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe></div><div class="webinar-text"><h3>${esc(v.title)}</h3>${v.description ? `<p>${esc(v.description)}</p>` : ''}<a class="card-link" href="https://www.youtube.com/watch?v=${encodeURIComponent(v.youtube_id)}" target="_blank" rel="noopener">Abrir en YouTube →</a></div></article>`).join('');
  }
  load();
})();
