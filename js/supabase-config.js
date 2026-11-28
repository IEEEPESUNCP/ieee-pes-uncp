/* Configuración pública de Supabase para IEEE PES UNCP.
 * La Project URL usa el dominio base del proyecto (sin /rest/v1/).
 * La clave sb_publishable_ está diseñada para el navegador; su seguridad depende
 * de mantener RLS y las políticas de acceso correctamente configuradas.
 * NUNCA coloques aquí sb_secret_ ni service_role.
 */
window.PES_SUPABASE_URL = 'https://zuhbspyktapmjjvtsnun.supabase.co';
window.PES_SUPABASE_ANON_KEY = 'sb_publishable_f8O5SQaHQhrCJZ2BzB3bTw_pIAjkNto';

(function () {
  const url = window.PES_SUPABASE_URL;
  const key = window.PES_SUPABASE_ANON_KEY;
  window.PES_SUPABASE_CONFIGURED = Boolean(
    url && key && !url.includes('TU-PROYECTO') && !key.includes('TU-CLAVE')
  );
  window.PES = window.PES || {};
  window.PES.client = window.PES_SUPABASE_CONFIGURED && window.supabase
    ? window.supabase.createClient(url, key, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
      })
    : null;
})();
