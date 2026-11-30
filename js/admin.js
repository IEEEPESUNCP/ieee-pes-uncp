(function () {
  'use strict';
  const P = window.PES;
  const $ = (s) => document.querySelector(s);
  const esc = P.esc;
  let currentUser = null;
  let lastCertificate = null;
  let certificatePage = 1;
  let certificateLoadVersion = 0;
  let certificateSearchTimer = null;
  const CERTIFICATES_PAGE_SIZE = 10;
  const safeFile = (name) => String(name || 'archivo.pdf').replace(/[^a-zA-Z0-9._-]/g, '_');
  const safeUrl = (value) => { const raw = String(value || '').trim(); if (!raw) return null; const u = new URL(raw); if (!['http:', 'https:'].includes(u.protocol)) throw new Error('Los enlaces deben comenzar con https:// o http://.'); return u.href; };
  const CERTIFICATE_TYPES = { participation: 'Participación', speaker: 'Ponente / Conferencista', organizer: 'Organizador', board_member: 'Miembro de junta directiva', volunteer: 'Voluntario', special_recognition: 'Reconocimiento especial' };

  async function init() {
    if (!P.requireBackend()) return;
    try {
      const auth = await P.requireSession({ admin: true });
      if (!auth) return;
      currentUser = auth.session.user;
      $('#admin-greeting').textContent = `Sesión de ${auth.profile.full_name || auth.profile.email}`;
      await Promise.all([loadEvents(), loadWebinars(), loadCertificates()]);
    } catch (error) { P.setMessage('#admin-message', error.message, 'error'); }
  }

  async function loadEvents() {
    const { data, error } = await P.client.from('events').select('*').order('event_date', { ascending: false });
    if (error) throw error;
    $('#events-table').innerHTML = data.length ? data.map(e => `<tr><td>${esc(e.title)}</td><td>${esc(e.event_date || '—')}</td><td>${e.is_published ? 'Publicado' : 'Borrador'}</td><td><div class="portal-actions"><button class="chip" data-event-edit="${e.id}">Editar</button><button class="chip" data-event-delete="${e.id}">Eliminar</button></div></td></tr>`).join('') : '<tr><td colspan="4">Aún no hay eventos registrados.</td></tr>';
  }
  $('#event-form')?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget; const button = form.querySelector('button[type="submit"]'); button.disabled = true;
    try {
      const fd = new FormData(form); let imageUrl = '';
      const file = fd.get('flyer');
      if (file && file.size) {
        if (!['image/jpeg','image/png','image/webp'].includes(file.type)) throw new Error('El flyer debe ser JPG, PNG o WebP.');
        if (file.size > 8 * 1024 * 1024) throw new Error('El flyer no debe superar 8 MB.');
        const path = `events/${crypto.randomUUID()}-${safeFile(file.name)}`;
        const up = await P.client.storage.from('media-public').upload(path, file, { upsert: false });
        if (up.error) throw up.error;
        imageUrl = P.client.storage.from('media-public').getPublicUrl(path).data.publicUrl;
      }
      const payload = { title: fd.get('title'), description: fd.get('description'), event_date: fd.get('event_date') || null, registration_url: safeUrl(fd.get('registration_url')), flyer_url: imageUrl || form.dataset.currentFlyer || null, is_published: fd.get('is_published') === 'on' };
      const editingId = fd.get('event_id');
      const query = editingId ? P.client.from('events').update(payload).eq('id', editingId) : P.client.from('events').insert(payload);
      const { error } = await query; if (error) throw error;
      form.reset(); delete form.dataset.currentFlyer; form.elements.event_id.value = ''; $('#event-cancel-edit').hidden = true;
      P.setMessage('#admin-message', editingId ? 'Evento actualizado.' : 'Evento guardado correctamente.', 'success'); await loadEvents();
    } catch (error) { P.setMessage('#admin-message', error.message, 'error'); }
    finally { button.disabled = false; }
  });
  $('#events-table')?.addEventListener('click', async (event) => {
    const edit = event.target.closest('[data-event-edit]');
    if (edit) {
      const { data, error } = await P.client.from('events').select('*').eq('id', edit.dataset.eventEdit).single();
      if (error) return P.setMessage('#admin-message', error.message, 'error');
      const f = $('#event-form'); f.elements.event_id.value = data.id; f.elements.title.value = data.title; f.elements.description.value = data.description || ''; f.elements.event_date.value = data.event_date || ''; f.elements.registration_url.value = data.registration_url || ''; f.elements.is_published.checked = data.is_published; f.dataset.currentFlyer = data.flyer_url || ''; $('#event-cancel-edit').hidden = false; f.scrollIntoView({ behavior: 'smooth', block: 'center' }); return;
    }
    const btn = event.target.closest('[data-event-delete]'); if (!btn || !confirm('¿Eliminar este evento?')) return;
    const { error } = await P.client.from('events').delete().eq('id', btn.dataset.eventDelete);
    if (error) P.setMessage('#admin-message', error.message, 'error'); else { P.setMessage('#admin-message', 'Evento eliminado.', 'success'); await loadEvents(); }
  });
  $('#event-cancel-edit')?.addEventListener('click', () => { $('#event-form').reset(); $('#event-form').elements.event_id.value = ''; delete $('#event-form').dataset.currentFlyer; $('#event-cancel-edit').hidden = true; });

  async function loadWebinars() {
    const { data, error } = await P.client.from('webinars').select('*').order('created_at', { ascending: false });
    if (error) throw error;
    $('#webinars-table').innerHTML = data.length ? data.map(w => `<tr><td>${esc(w.title)}</td><td>${esc(w.youtube_id)}</td><td>${w.is_published ? 'Publicado' : 'Borrador'}</td><td><div class="portal-actions"><button class="chip" data-webinar-edit="${w.id}">Editar</button><button class="chip" data-webinar-delete="${w.id}">Eliminar</button></div></td></tr>`).join('') : '<tr><td colspan="4">Aún no hay webinars.</td></tr>';
  }
  $('#webinar-form')?.addEventListener('submit', async (event) => {
    event.preventDefault(); const form = event.currentTarget; const button = form.querySelector('button[type="submit"]'); button.disabled = true;
    try {
      const fd = new FormData(form); const yt = String(fd.get('youtube_id')).trim();
      if (!/^[\w-]{6,15}$/.test(yt)) throw new Error('Introduce el ID del video de YouTube, no la URL completa.');
      const payload = { title: fd.get('title'), youtube_id: yt, description: fd.get('description'), is_published: fd.get('is_published') === 'on' };
      const editingId = fd.get('webinar_id');
      const query = editingId ? P.client.from('webinars').update(payload).eq('id', editingId) : P.client.from('webinars').insert(payload);
      const { error } = await query;
      if (error) throw error; form.reset(); form.elements.webinar_id.value = ''; $('#webinar-cancel-edit').hidden = true; P.setMessage('#admin-message', editingId ? 'Webinar actualizado.' : 'Webinar guardado.', 'success'); await loadWebinars();
    } catch (error) { P.setMessage('#admin-message', error.message, 'error'); }
    finally { button.disabled = false; }
  });
  $('#webinars-table')?.addEventListener('click', async (event) => {
    const edit = event.target.closest('[data-webinar-edit]');
    if (edit) {
      const { data, error } = await P.client.from('webinars').select('*').eq('id', edit.dataset.webinarEdit).single();
      if (error) return P.setMessage('#admin-message', error.message, 'error');
      const f = $('#webinar-form'); f.elements.webinar_id.value = data.id; f.elements.title.value = data.title; f.elements.youtube_id.value = data.youtube_id; f.elements.description.value = data.description || ''; f.elements.is_published.checked = data.is_published; $('#webinar-cancel-edit').hidden = false; f.scrollIntoView({ behavior: 'smooth', block: 'center' }); return;
    }
    const btn = event.target.closest('[data-webinar-delete]'); if (!btn || !confirm('¿Eliminar este webinar?')) return;
    const { error } = await P.client.from('webinars').delete().eq('id', btn.dataset.webinarDelete);
    if (error) P.setMessage('#admin-message', error.message, 'error'); else { P.setMessage('#admin-message', 'Webinar eliminado.', 'success'); await loadWebinars(); }
  });
  $('#webinar-cancel-edit')?.addEventListener('click', () => { $('#webinar-form').reset(); $('#webinar-form').elements.webinar_id.value = ''; $('#webinar-cancel-edit').hidden = true; });

  async function sendCertificateEmail(certificateId) {
    const { data, error } = await P.client.functions.invoke('send-certificate', {
      body: { certificateId }
    });
    if (error) {
      let detail = error.message || 'No se pudo enviar el correo.';
      try {
        const response = error.context;
        if (response && typeof response.json === 'function') {
          const payload = await response.json();
          if (payload.error) detail = payload.error;
        }
      } catch (_) {}
      throw new Error(detail);
    }
    if (data?.error) throw new Error(data.error);
    return data;
  }

  async function loadCertificates() {
    const requestVersion = ++certificateLoadVersion;
    const typeFilter = $('#certificate-type-filter')?.value || 'all';
    const rawSearch = String($('#certificate-search')?.value || '').trim();
    // Mantener la expresión OR segura y simple para los filtros de PostgREST.
    const searchTerm = rawSearch.replace(/[^\p{L}\p{N}\s@._+-]/gu, ' ').replace(/\s+/g, ' ').trim();

    let query = P.client.from('certificates')
      .select('id,full_name,recipient_email,title,event_name,certificate_type,issued_at,verification_code,status,owner_id', { count: 'exact' })
      .order('issued_at', { ascending: false });

    if (typeFilter !== 'all') query = query.eq('certificate_type', typeFilter);
    if (searchTerm) {
      const pattern = `%${searchTerm}%`;
      query = query.or([
        `full_name.ilike.${pattern}`,
        `recipient_email.ilike.${pattern}`,
        `event_name.ilike.${pattern}`,
        `title.ilike.${pattern}`,
        `verification_code.ilike.${pattern}`
      ].join(','));
    }

    const from = (certificatePage - 1) * CERTIFICATES_PAGE_SIZE;
    const to = from + CERTIFICATES_PAGE_SIZE - 1;
    const { data, error, count } = await query.range(from, to);
    if (requestVersion !== certificateLoadVersion) return;
    if (error) throw error;

    const total = count || 0;
    const totalPages = Math.max(1, Math.ceil(total / CERTIFICATES_PAGE_SIZE));
    if (certificatePage > totalPages) {
      certificatePage = totalPages;
      return loadCertificates();
    }

    $('#certificates-table').innerHTML = data?.length
      ? data.map(c => {
          const typeLabel = CERTIFICATE_TYPES[c.certificate_type] || 'Participación';
          const accountLabel = c.owner_id ? 'Cuenta vinculada' : 'Pendiente de registro';
          const statusLabel = c.status === 'valid' ? 'Válido' : 'Revocado';
          return `<tr><td>${esc(c.full_name)}</td><td>${esc(c.recipient_email)}</td><td>${esc(typeLabel)}</td><td>${esc(c.event_name)}</td><td>${esc(c.verification_code)}</td><td>${esc(statusLabel)}<br><small>${esc(accountLabel)}</small></td><td><button class="chip" data-cert-revoke="${c.id}" ${c.status === 'revoked' ? 'disabled' : ''}>Revocar</button></td></tr>`;
        }).join('')
      : '<tr><td colspan="6">No hay certificados que coincidan con la búsqueda.</td></tr>';

    $('#certificate-page-info').textContent = total
      ? `Página ${certificatePage} de ${totalPages} · ${total} certificado${total === 1 ? '' : 's'}`
      : 'No hay certificados registrados';
    $('#certificate-prev').disabled = certificatePage <= 1 || total === 0;
    $('#certificate-next').disabled = certificatePage >= totalPages || total === 0;
  }

  function resetCertificatePageAndLoad() {
    certificatePage = 1;
    loadCertificates().catch(error => P.setMessage('#admin-message', error.message, 'error'));
  }

  $('#certificate-type-filter')?.addEventListener('change', resetCertificatePageAndLoad);
  $('#certificate-search')?.addEventListener('input', () => {
    clearTimeout(certificateSearchTimer);
    certificateSearchTimer = setTimeout(resetCertificatePageAndLoad, 250);
  });
  $('#certificate-prev')?.addEventListener('click', () => {
    if (certificatePage <= 1) return;
    certificatePage -= 1;
    loadCertificates().catch(error => P.setMessage('#admin-message', error.message, 'error'));
  });
  $('#certificate-next')?.addEventListener('click', () => {
    certificatePage += 1;
    loadCertificates().catch(error => P.setMessage('#admin-message', error.message, 'error'));
  });
  $('#certificate-form')?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    let createdCertificateId = null;
    let certificatePath = null;
    let issuanceCompleted = false;
    try {
      if (!window.PDFLib?.PDFDocument) throw new Error('No se cargó el componente para insertar el QR en el PDF. Recarga la página e inténtalo de nuevo.');

      const fd = new FormData(form);
      const email = String(fd.get('email')).trim().toLowerCase();
      const { data: profile, error: profileError } = await P.client
        .from('profiles').select('id,full_name,email,email_confirmed_at').eq('email', email).maybeSingle();
      if (profileError) throw new Error(`No se pudo comprobar el correo del destinatario: ${profileError.message}`);
      // Una cuenta no verificada no debe apropiarse de certificados emitidos a ese correo.
      const confirmedProfile = profile?.email_confirmed_at ? profile : null;

      const pdf = fd.get('pdf');
      if (!pdf || !pdf.size || pdf.type !== 'application/pdf') throw new Error('Adjunta un archivo PDF válido.');
      if (pdf.size > 12 * 1024 * 1024) throw new Error('El certificado no debe superar 12 MB.');

      const certId = crypto.randomUUID();
      // Código breve y aleatorio para imprimir en el PDF. El QR y la verificación usan exactamente el mismo código.
      const verificationCode = `PES-${Array.from(crypto.getRandomValues(new Uint8Array(6)), byte => byte.toString(16).padStart(2, '0')).join('').toUpperCase()}`;

      // Los PDF aún no asignados se guardan bajo una ruta neutral; Storage autoriza la descarga según owner_id.
      certificatePath = `${confirmedProfile?.id || 'pending'}/${certId}.pdf`;

      // Se registra el código breve de verificación; la restricción UNIQUE de la base de datos evita duplicados.
      const { data, error } = await P.client.from('certificates').insert({
        id: certId, verification_code: verificationCode, owner_id: confirmedProfile?.id || null, recipient_email: email,
        full_name: fd.get('full_name'), title: fd.get('title'),
        event_name: fd.get('event_name'), certificate_type: fd.get('certificate_type') || 'participation', issued_at: fd.get('issued_at'),
        storage_path: certificatePath, status: 'valid'
      }).select().single();
      if (error) throw error;
      createdCertificateId = data.id;

      // El QR apunta a la página pública de verificación de este certificado.
      const verifyUrl = new URL('verificar.html', location.href);
      verifyUrl.searchParams.set('code', data.verification_code);
      $('#certificate-qr').innerHTML = '';
      new QRCode($('#certificate-qr'), {
        text: verifyUrl.href, width: 220, height: 220,
        correctLevel: QRCode.CorrectLevel.M
      });

      const qrCanvas = $('#certificate-qr canvas');
      if (!qrCanvas) throw new Error('No se pudo generar la imagen QR. Vuelve a intentarlo.');

      // Inserta un QR compacto y su código legible en la primera página, con margen respecto a los bordes.
      let pdfDocument;
      try {
        pdfDocument = await window.PDFLib.PDFDocument.load(await pdf.arrayBuffer());
      } catch (pdfError) {
        throw new Error('No se pudo modificar este PDF. Comprueba que no esté dañado ni protegido con contraseña.');
      }
      const pages = pdfDocument.getPages();
      if (!pages.length) throw new Error('El PDF no contiene páginas.');
      const page = pages[0];
      const qrPngBytes = await (await fetch(qrCanvas.toDataURL('image/png'))).arrayBuffer();
      const qrImage = await pdfDocument.embedPng(qrPngBytes);
      const { width: pageWidth, height: pageHeight } = page.getSize();

      // El conjunto se desplaza hacia arriba y a la izquierda respecto a la posición anterior.
      const qrSize = 72;
      const panelWidth = 88;
      const panelHeight = 96;
      const rightMargin = Math.min(120, Math.max(72, pageWidth * 0.14));
      const bottomMargin = Math.min(108, Math.max(82, pageHeight * 0.16));
      const panelX = Math.max(12, pageWidth - panelWidth - rightMargin);
      const panelY = Math.max(24, Math.min(pageHeight - panelHeight - 24, bottomMargin));

      page.drawRectangle({
        x: panelX, y: panelY, width: panelWidth, height: panelHeight,
        color: window.PDFLib.rgb(1, 1, 1),
        borderColor: window.PDFLib.rgb(0.86, 0.88, 0.90),
        borderWidth: 0.5
      });
      page.drawImage(qrImage, {
        x: panelX + (panelWidth - qrSize) / 2,
        y: panelY + 19,
        width: qrSize,
        height: qrSize
      });

      const codeFont = await pdfDocument.embedFont(window.PDFLib.StandardFonts.HelveticaBold);
      const codeLabel = `Código: ${data.verification_code}`;
      const codeFontSize = 6.5;
      const codeTextWidth = codeFont.widthOfTextAtSize(codeLabel, codeFontSize);
      page.drawText(codeLabel, {
        x: panelX + Math.max(2, (panelWidth - codeTextWidth) / 2),
        y: panelY + 6,
        size: codeFontSize,
        font: codeFont,
        color: window.PDFLib.rgb(0.20, 0.28, 0.34),
        maxWidth: panelWidth - 4
      });

      const finalPdfBytes = await pdfDocument.save();
      const finalPdf = new Blob([finalPdfBytes], { type: 'application/pdf' });
      const upload = await P.client.storage.from('certificados').upload(
        certificatePath, finalPdf, { contentType: 'application/pdf', upsert: false }
      );
      if (upload.error) throw upload.error;

      issuanceCompleted = true;
      lastCertificate = data;
      let emailStatus = '';
      try {
        const sent = await sendCertificateEmail(data.id);
        emailStatus = ` Además, se envió el PDF al correo ${sent.sentTo}.`;
      } catch (mailError) {
        emailStatus = ` El certificado quedó guardado, pero no se pudo enviar el correo: ${mailError.message}. Configura la función de envío y luego usa «Reenviar correo».`;
      }
      form.reset();
      $('#certificate-result').hidden = false;
      $('#certificate-result-code').textContent = data.verification_code;
      $('#certificate-result-link').href = verifyUrl.href;
      $('#certificate-result-link').textContent = verifyUrl.href;
      const assignmentStatus = confirmedProfile
        ? ' El certificado quedó vinculado a la cuenta existente.'
        : ' El certificado quedó pendiente de vinculación. Cuando la persona se registre y confirme este mismo correo, aparecerá en «Mis certificados».';
      P.setMessage('#admin-message', 'Certificado emitido. El PDF guardado ya contiene el QR en la esquina inferior derecha.' + assignmentStatus + emailStatus, emailStatus.includes('no se pudo enviar') ? 'warning' : 'success');
      $('#certificate-email-retry').hidden = false;
      $('#certificate-email-retry').dataset.certificateId = data.id;
      $('#certificate-email-retry').textContent = 'Reenviar certificado por correo';
      certificatePage = 1;
      await loadCertificates();
    } catch (error) {
      // Si falló el proceso antes de guardar el PDF final, se elimina el registro incompleto.
      if (createdCertificateId && !issuanceCompleted) {
        try { if (certificatePath) await P.client.storage.from('certificados').remove([certificatePath]); } catch (_) {}
        try { await P.client.from('certificates').delete().eq('id', createdCertificateId); } catch (_) {}
      }
      P.setMessage('#admin-message', error.message || 'No se pudo emitir el certificado.', 'error');
    } finally {
      button.disabled = false;
    }
  });
  $('#certificate-email-retry')?.addEventListener('click', async (event) => {
    const button = event.currentTarget;
    const id = button.dataset.certificateId;
    if (!id) return;
    button.disabled = true;
    try {
      const sent = await sendCertificateEmail(id);
      P.setMessage('#admin-message', `Correo enviado correctamente a ${sent.sentTo} (evento: ${sent.eventName}).`, 'success');
    } catch (error) {
      P.setMessage('#admin-message', `No se pudo enviar el correo: ${error.message}`, 'error');
    } finally {
      button.disabled = false;
    }
  });

  $('#certificates-table')?.addEventListener('click', async (event) => {
    const btn = event.target.closest('[data-cert-revoke]'); if (!btn || !confirm('¿Revocar este certificado? La verificación pública mostrará que ya no es válido.')) return;
    const { error } = await P.client.from('certificates').update({ status: 'revoked' }).eq('id', btn.dataset.certRevoke);
    if (error) P.setMessage('#admin-message', error.message, 'error'); else { P.setMessage('#admin-message', 'Certificado revocado.', 'success'); await loadCertificates(); }
  });
  $('#logout')?.addEventListener('click', async () => { await P.client.auth.signOut(); location.href = 'acceso.html'; });
  $('#download-qr')?.addEventListener('click', () => {
    const canvas = $('#certificate-qr canvas'); const image = $('#certificate-qr img');
    const url = canvas ? canvas.toDataURL('image/png') : image?.src; if (!url) return;
    const a = document.createElement('a'); a.href = url; a.download = `${lastCertificate?.verification_code || 'certificado'}-QR.png`; a.click();
  });
  init();
})();
