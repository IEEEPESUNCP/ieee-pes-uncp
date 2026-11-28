(function () {
  'use strict';
  const P = window.PES;
  const loginForm = document.querySelector('#login-form');
  const signupForm = document.querySelector('#signup-form');
  if (!P.requireBackend()) {
    [loginForm, signupForm].forEach((f) => f && [...f.elements].forEach((el) => { el.disabled = true; }));
    return;
  }
  loginForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = loginForm.querySelector('button[type="submit"]'); button.disabled = true;
    P.setMessage('#auth-message', 'Iniciando sesión…');
    const form = new FormData(loginForm);
    const { data, error } = await P.client.auth.signInWithPassword({ email: form.get('email'), password: form.get('password') });
    button.disabled = false;
    if (error) return P.setMessage('#auth-message', error.message, 'error');
    const profile = await P.getProfile(data.user.id);
    location.href = profile.role === 'admin' ? 'admin.html' : 'mis-certificados.html';
  });
  signupForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = signupForm.querySelector('button[type="submit"]'); button.disabled = true;
    const form = new FormData(signupForm);
    const { data, error } = await P.client.auth.signUp({
      email: form.get('email'), password: form.get('password'),
      options: {
        data: { full_name: form.get('full_name'), public_name_consent: form.get('public_name_consent') === 'on' },
        emailRedirectTo: location.origin + location.pathname.replace(/[^/]*$/, 'acceso.html')
      }
    });
    button.disabled = false;
    if (error) return P.setMessage('#auth-message', error.message, 'error');
    P.setMessage('#auth-message', data.session
      ? '¡Cuenta creada! Ya puedes iniciar sesión.'
      : '¡Casi listo! Te enviamos un correo. Abre tu bandeja de entrada, busca el mensaje de IEEE PES UNCP y pulsa el botón «Confirmar correo electrónico». No basta con recibirlo: debes abrirlo y confirmar. Después vuelve aquí e inicia sesión. Revisa también Spam o Promociones.', 'success');
    signupForm.reset();
  });

  document.querySelector('#resend-confirmation')?.addEventListener('click', async () => {
    const email = document.querySelector('#signup-email')?.value.trim().toLowerCase();
    if (!email) return P.setMessage('#auth-message', 'Escribe primero tu correo en el formulario «Crear cuenta».', 'warning');
    const button = document.querySelector('#resend-confirmation');
    button.disabled = true;
    const { error } = await P.client.auth.resend({
      type: 'signup',
      email,
      options: { emailRedirectTo: location.origin + location.pathname.replace(/[^/]*$/, 'acceso.html') }
    });
    button.disabled = false;
    P.setMessage('#auth-message', error
      ? 'No se pudo reenviar el correo. Verifica que hayas escrito el mismo correo con el que te registraste y que el registro esté pendiente de confirmación.'
      : 'Solicitud enviada. Revisa tu bandeja de entrada y también Spam o Promociones. Abre el mensaje más reciente y pulsa «Confirmar correo electrónico».', error ? 'error' : 'success');
  });
  P.client.auth.onAuthStateChange((event) => {
    if (event === 'PASSWORD_RECOVERY') document.querySelector('#new-password-form').hidden = false;
  });
  document.querySelector('#new-password-form')?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const password = new FormData(event.currentTarget).get('password');
    const { error } = await P.client.auth.updateUser({ password });
    if (error) return P.setMessage('#auth-message', error.message, 'error');
    event.currentTarget.reset(); event.currentTarget.hidden = true;
    P.setMessage('#auth-message', 'Tu contraseña se actualizó. Ya puedes iniciar sesión.', 'success');
  });
  document.querySelector('#reset-password')?.addEventListener('click', async () => {
    const email = document.querySelector('#login-email').value.trim();
    if (!email) return P.setMessage('#auth-message', 'Escribe primero tu correo en el campo de acceso.', 'warning');
    const { error } = await P.client.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname.replace(/[^/]*$/, 'acceso.html') });
    P.setMessage('#auth-message', error ? error.message : 'Si el correo está registrado, recibirás instrucciones para cambiar tu contraseña.', error ? 'error' : 'success');
  });
})();
