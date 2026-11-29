(function () {
  'use strict';
  const P = window.PES; const esc = P.esc;
  const form = document.querySelector('#verify-form');
  const result = document.querySelector('#verify-result');
  const params = new URLSearchParams(location.search);
  const initial = params.get('code'); if (initial) document.querySelector('#verification-code').value = initial;
  if (!P.requireBackend()) { form.querySelector('button').disabled = true; return; }
  async function verify(rawCode) {
    const code = String(rawCode || '').trim().toUpperCase();
    result.hidden = true;
    if (!code) return P.setMessage('#verify-message', 'Ingresa el código de validación.', 'warning');
    P.setMessage('#verify-message', 'Consultando el registro…');
    const { data, error } = await P.client.rpc('verify_certificate', { p_code: code });
    if (error) return P.setMessage('#verify-message', 'No se pudo completar la consulta. Inténtalo de nuevo más tarde.', 'error');
    if (!data || !data.length) return P.setMessage('#verify-message', 'No se encontró un certificado con ese código.', 'error');
    const c = data[0];
    document.querySelector('#verify-status').textContent = c.status === 'valid' ? 'CERTIFICADO VÁLIDO' : 'CERTIFICADO REVOCADO';
    document.querySelector('#verify-status').className = `status-label ${c.status === 'valid' ? 'status-valid' : 'status-revoked'}`;
    document.querySelector('#verify-name').textContent = c.full_name;
    document.querySelector('#verify-title').textContent = c.title;
    document.querySelector('#verify-event').textContent = c.event_name;
    const typeLabels = { participation: 'Participación', speaker: 'Ponente / Conferencista', organizer: 'Organizador', board_member: 'Miembro de junta directiva', volunteer: 'Voluntario', special_recognition: 'Reconocimiento especial' };
    document.querySelector('#verify-type').textContent = typeLabels[c.certificate_type] || 'Participación';
    document.querySelector('#verify-date').textContent = c.issued_at;
    document.querySelector('#verify-code').textContent = code;
    result.hidden = false;
    P.setMessage('#verify-message', 'Consulta completada. Esta ficha no expone ni permite descargar el PDF privado.', 'success');
  }
  form.addEventListener('submit', (event) => { event.preventDefault(); verify(document.querySelector('#verification-code').value); });
  if (initial) verify(initial);
})();
