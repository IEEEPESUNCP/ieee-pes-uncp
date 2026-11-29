(function () {
  'use strict';
  const P = window.PES; const esc = P.esc;
  async function init() {
    if (!P.requireBackend()) return;
    try {
      const auth = await P.requireSession(); if (!auth) return;
      document.querySelector('#member-greeting').textContent = `Hola, ${auth.profile.full_name || auth.profile.email}`;
      const { data, error } = await P.client.from('certificates').select('id,title,event_name,certificate_type,issued_at,verification_code,status,storage_path').eq('owner_id', auth.session.user.id).order('issued_at', { ascending: false });
      if (error) throw error;
      const list = document.querySelector('#member-certificates');
      if (!data.length) { list.innerHTML = '<p class="msg">Todavía no tienes certificados asignados. Cuando la directiva emita uno a tu cuenta, aparecerá aquí.</p>'; return; }
      const typeLabels = { participation: 'Participación', speaker: 'Ponente / Conferencista', organizer: 'Organizador', board_member: 'Miembro de junta directiva', volunteer: 'Voluntario', special_recognition: 'Reconocimiento especial' };
      list.innerHTML = data.map(c => `<article class="card"><div class="card-body"><span class="fecha">${esc(c.status === 'valid' ? 'Válido' : 'Revocado')}</span><h3>${esc(c.title)}</h3><p>${esc(c.event_name)}</p><p class="meta">Tipo: ${esc(typeLabels[c.certificate_type] || 'Participación')}</p><p class="meta">Emisión: ${esc(c.issued_at)}</p><p class="meta">Código: ${esc(c.verification_code)}</p><div class="acciones"><button class="btn btn-azul" data-download-cert="${esc(c.storage_path)}" ${c.status !== 'valid' ? 'disabled' : ''}>Descargar PDF</button><a class="chip" href="verificar.html?code=${encodeURIComponent(c.verification_code)}">Verificar</a></div></div></article>`).join('');
    } catch (error) { P.setMessage('#backend-notice', error.message, 'error'); }
  }
  document.querySelector('#member-certificates')?.addEventListener('click', async (event) => {
    const btn = event.target.closest('[data-download-cert]'); if (!btn) return;
    btn.disabled = true;
    const { data, error } = await P.client.storage.from('certificados').createSignedUrl(btn.dataset.downloadCert, 60);
    btn.disabled = false;
    if (error) return P.setMessage('#backend-notice', error.message, 'error');
    window.open(data.signedUrl, '_blank', 'noopener');
  });
  document.querySelector('#logout')?.addEventListener('click', async () => { await P.client.auth.signOut(); location.href = 'acceso.html'; });
  init();
})();
