(function () {
  'use strict';
  const P = window.PES = window.PES || {};
  P.esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
  P.setMessage = (target, message, kind = 'info') => {
    const el = typeof target === 'string' ? document.querySelector(target) : target;
    if (!el) return;
    el.textContent = message;
    el.className = `notice notice-${kind}`;
    el.hidden = false;
  };
  P.requireBackend = () => {
    if (!window.PES_SUPABASE_CONFIGURED || !P.client) {
      P.setMessage('#backend-notice', 'El portal está preparado, pero todavía falta conectar Supabase. Consulta SETUP-PORTAL.md para configurar la autenticación y la base de datos.', 'warning');
      return false;
    }
    return true;
  };
  P.getProfile = async (userId) => {
    const { data, error } = await P.client.from('profiles').select('id,email,full_name,role').eq('id', userId).single();
    if (error) throw error;
    return data;
  };
  P.requireSession = async ({ admin = false, redirect = 'acceso.html' } = {}) => {
    const { data: { session } } = await P.client.auth.getSession();
    if (!session) { location.href = redirect; return null; }
    const profile = await P.getProfile(session.user.id);
    if (admin && profile.role !== 'admin') {
      await P.client.auth.signOut();
      P.setMessage('#backend-notice', 'Esta cuenta no tiene permisos de administración.', 'error');
      return null;
    }
    return { session, profile };
  };
})();
