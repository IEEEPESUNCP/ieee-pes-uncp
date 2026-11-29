/* Administración de secciones institucionales de IEEE PES UNCP. */
(function () {
  'use strict';
  const P = window.PES;
  const $ = (s) => document.querySelector(s);
  if (!P?.client) return;

  const definitions = {
    news: { label: 'Noticias', fields: [
      { key: 'titulo', label: 'Título', type: 'text', required: true },
      { key: 'fecha', label: 'Fecha', type: 'date' },
      { key: 'resumen', label: 'Resumen', type: 'textarea' },
      { key: 'imagen', label: 'Imagen de portada', type: 'image' },
      { key: 'enlace', label: 'Enlace de la noticia (opcional)', type: 'url' },
      { key: 'pdf', label: 'PDF o documento (URL opcional)', type: 'url' }
    ]},
    courses: { label: 'Cursos', fields: [
      { key: 'titulo', label: 'Nombre del curso', type: 'text', required: true },
      { key: 'instructor', label: 'Instructor', type: 'text' },
      { key: 'descripcion', label: 'Descripción', type: 'textarea' },
      { key: 'poster', label: 'Imagen o afiche', type: 'image' },
      { key: 'session_name', label: 'Nombre de la sesión (opcional)', type: 'text' },
      { key: 'session_video', label: 'ID del video de YouTube (opcional)', type: 'youtube' },
      { key: 'document_name', label: 'Nombre del material (opcional)', type: 'text' },
      { key: 'document_pdf', label: 'URL del material PDF (opcional)', type: 'url' }
    ]},
    projects: { label: 'Proyectos', fields: [
      { key: 'titulo', label: 'Nombre del proyecto', type: 'text', required: true },
      { key: 'estado', label: 'Estado o periodo', type: 'text' },
      { key: 'integrantes', label: 'Integrantes', type: 'text' },
      { key: 'resumen', label: 'Descripción', type: 'textarea' },
      { key: 'imagen', label: 'Imagen del proyecto', type: 'image' },
      { key: 'enlace', label: 'Enlace externo (opcional)', type: 'url' },
      { key: 'pdf', label: 'Documento PDF (URL opcional)', type: 'url' }
    ]},
    team: { label: 'Junta Directiva', fields: [
      { key: 'nombre', label: 'Nombre completo', type: 'text', required: true },
      { key: 'cargo', label: 'Cargo', type: 'text', required: true },
      { key: 'periodo', label: 'Periodo', type: 'text' },
      { key: 'foto', label: 'Fotografía', type: 'image' },
      { key: 'linkedin', label: 'LinkedIn (opcional)', type: 'url' }
    ]},
    gallery: { label: 'Galería', fields: [
      { key: 'pie', label: 'Descripción o pie de foto', type: 'text', required: true },
      { key: 'imagen', label: 'Fotografía', type: 'image', required: true }
    ]},
    partners: { label: 'Aliados', fields: [
      { key: 'nombre', label: 'Nombre del aliado', type: 'text', required: true },
      { key: 'logo', label: 'Logo', type: 'image' },
      { key: 'url', label: 'Página web o red social (opcional)', type: 'url' }
    ]},
    achievements: { label: 'Logros', fields: [
      { key: 'anio', label: 'Año', type: 'text', required: true },
      { key: 'titulo', label: 'Logro o reconocimiento', type: 'text', required: true },
      { key: 'descripcion', label: 'Descripción', type: 'textarea' }
    ]},
    resources: { label: 'Recursos', fields: [
      { key: 'categoria', label: 'Categoría', type: 'text', required: true },
      { key: 'nombre', label: 'Nombre del recurso', type: 'text', required: true },
      { key: 'pdf', label: 'URL del PDF (opcional)', type: 'url' },
      { key: 'enlace', label: 'Enlace externo (opcional)', type: 'url' }
    ]}
  };

  let activeUser = null;
  let editingId = null;

  const esc = P.esc;
  const safeFile = (name) => String(name || 'imagen').replace(/[^a-zA-Z0-9._-]/g, '_');
  const validUrl = (value) => {
    const raw = String(value || '').trim();
    if (!raw) return '';
    const parsed = new URL(raw, location.href);
    if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('Los enlaces deben usar http:// o https://.');
    return parsed.href;
  };

  function renderFields(section, values = {}) {
    const target = $('#content-fields');
    const def = definitions[section];
    if (!target || !def) return;
    target.innerHTML = def.fields.map(field => {
      const value = values[field.key] ?? '';
      const req = field.required ? 'required' : '';
      if (field.type === 'textarea') {
        return `<label>${esc(field.label)}<textarea name="${field.key}" rows="3" ${req}>${esc(value)}</textarea></label>`;
      }
      if (field.type === 'image') {
        return `<label>${esc(field.label)}<input type="url" name="${field.key}" value="${esc(value)}" placeholder="https://… (o sube una imagen abajo)"><input type="file" name="upload_${field.key}" accept="image/jpeg,image/png,image/webp"><small class="muted">JPG, PNG o WebP; máximo 8 MB.</small></label>`;
      }
      const type = field.type === 'youtube' ? 'text' : field.type;
      const pattern = field.type === 'youtube' ? 'pattern="[A-Za-z0-9_-]{6,15}" maxlength="15"' : '';
      const placeholder = field.type === 'youtube' ? 'Ej. BQxL_7yhjfQ' : field.type === 'url' ? 'https://…' : '';
      return `<label>${esc(field.label)}<input type="${type}" name="${field.key}" value="${esc(value)}" placeholder="${placeholder}" ${pattern} ${req}></label>`;
    }).join('');
  }

  function getTitle(row) {
    const c = row.content || {};
    return c.titulo || c.nombre || c.pie || c.cargo || c.anio || 'Contenido sin título';
  }

  async function loadRows() {
    const section = $('#content-section').value;
    const body = $('#site-content-table');
    body.innerHTML = '<tr><td colspan="4">Cargando contenido…</td></tr>';
    const { data, error } = await P.client.from('site_content')
      .select('id,section,content,is_published,sort_order,created_at')
      .eq('section', section)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: false });
    if (error) {
      body.innerHTML = '<tr><td colspan="4">No se pudo cargar. Ejecuta primero el SQL de configuración de contenido.</td></tr>';
      P.setMessage('#admin-message', error.message, 'error');
      return;
    }
    if (!data?.length) {
      body.innerHTML = '<tr><td colspan="4">Todavía no hay registros en esta sección.</td></tr>';
      return;
    }
    body.innerHTML = data.map(row => `<tr>
      <td>${esc(getTitle(row))}</td>
      <td>${row.is_published ? 'Publicado' : 'Borrador'}</td>
      <td>${Number(row.sort_order) || 0}</td>
      <td><div class="portal-actions">
        <button type="button" class="chip" data-content-edit="${row.id}">Editar</button>
        <button type="button" class="chip" data-content-toggle="${row.id}" data-published="${row.is_published}">${row.is_published ? 'Pasar a borrador' : 'Publicar'}</button>
        <button type="button" class="chip" data-content-delete="${row.id}">Eliminar</button>
      </div></td></tr>`).join('');
    body._rows = data;
  }

  async function uploadImages(section, rowId, content) {
    const def = definitions[section];
    for (const field of def.fields.filter(f => f.type === 'image')) {
      const input = $('#content-form').elements['upload_' + field.key];
      const file = input?.files?.[0];
      if (!file) continue;
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('Las imágenes deben ser JPG, PNG o WebP.');
      if (file.size > 8 * 1024 * 1024) throw new Error('Cada imagen debe pesar máximo 8 MB.');
      const path = `site-content/${section}/${rowId}-${field.key}-${safeFile(file.name)}`;
      const { error } = await P.client.storage.from('media-public').upload(path, file, { upsert: true, contentType: file.type });
      if (error) throw error;
      content[field.key] = P.client.storage.from('media-public').getPublicUrl(path).data.publicUrl;
    }
  }

  function collectContent(section) {
    const form = $('#content-form');
    const content = {};
    for (const field of definitions[section].fields) {
      if (field.type === 'image') {
        content[field.key] = String(form.elements[field.key].value || '').trim();
      } else {
        content[field.key] = String(form.elements[field.key].value || '').trim();
      }
    }
    for (const field of definitions[section].fields) {
      if (field.type === 'url' && content[field.key]) content[field.key] = validUrl(content[field.key]);
      if (field.type === 'youtube' && content[field.key] && !/^[A-Za-z0-9_-]{6,15}$/.test(content[field.key])) {
        throw new Error('Escribe solo el ID de YouTube (entre 6 y 15 caracteres).');
      }
    }
    if (section === 'courses') {
      content.sesiones = content.session_video ? [{ nombre: content.session_name || 'Sesión', video: content.session_video }] : [];
      content.documentos = content.document_pdf ? [{ nombre: content.document_name || 'Material del curso', pdf: content.document_pdf }] : [];
      delete content.session_name;
      delete content.session_video;
      delete content.document_name;
      delete content.document_pdf;
    }
    return content;
  }

  function resetForm() {
    editingId = null;
    // El selector de sección forma parte del formulario; conservar su valor
    // evita que form.reset() lo devuelva siempre a "Junta Directiva".
    const sectionSelector = $('#content-section');
    const selectedSection = sectionSelector?.value || 'team';
    $('#content-form').reset();
    if (sectionSelector) sectionSelector.value = selectedSection;
    $('#content-form').elements.is_published.checked = true;
    $('#content-form').elements.sort_order.value = '0';
    $('#content-save').textContent = 'Guardar contenido';
  }

  async function init() {
    try {
      const auth = await P.requireSession({ admin: true });
      if (!auth) return;
      activeUser = auth.session.user;
      const section = $('#content-section');
      section.addEventListener('change', () => {
        resetForm();
        renderFields(section.value);
        loadRows();
      });
      $('#content-form').addEventListener('submit', async (event) => {
        event.preventDefault();
        const button = $('#content-save');
        button.disabled = true;
        try {
          const key = section.value;
          const content = collectContent(key);
          const payload = {
            section: key,
            content,
            is_published: $('#content-form').elements.is_published.checked,
            sort_order: Number($('#content-form').elements.sort_order.value) || 0,
            created_by: activeUser.id
          };
          let id = editingId || crypto.randomUUID();
          await uploadImages(key, id, content);
          const result = editingId
            ? await P.client.from('site_content').update(payload).eq('id', editingId)
            : await P.client.from('site_content').insert({ id, ...payload });
          if (result.error) throw result.error;
          P.setMessage('#admin-message', editingId ? 'Contenido actualizado.' : 'Contenido guardado.', 'success');
          resetForm();
          renderFields(section.value);
          await loadRows();
        } catch (error) {
          P.setMessage('#admin-message', error.message || 'No se pudo guardar el contenido.', 'error');
        } finally {
          button.disabled = false;
        }
      });

      $('#content-cancel').addEventListener('click', () => {
        resetForm();
        renderFields(section.value);
      });

      $('#site-content-table').addEventListener('click', async (event) => {
        const button = event.target.closest('button');
        if (!button) return;
        const id = button.dataset.contentEdit || button.dataset.contentToggle || button.dataset.contentDelete;
        const { data: row, error } = await P.client.from('site_content')
          .select('id,section,content,is_published,sort_order')
          .eq('id', id).single();
        if (error) return P.setMessage('#admin-message', error.message, 'error');
        if (button.hasAttribute('data-content-edit')) {
          editingId = row.id;
          const c = row.content || {};
          if (section.value === 'courses') {
            c.session_name = c.sesiones?.[0]?.nombre || '';
            c.session_video = c.sesiones?.[0]?.video || '';
            c.document_name = c.documentos?.[0]?.nombre || '';
            c.document_pdf = c.documentos?.[0]?.pdf || '';
          }
          renderFields(section.value, c);
          const form = $('#content-form');
          form.elements.is_published.checked = row.is_published;
          form.elements.sort_order.value = row.sort_order ?? 0;
          $('#content-save').textContent = 'Guardar cambios';
          form.scrollIntoView({ behavior: 'smooth', block: 'center' });
        } else if (button.hasAttribute('data-content-toggle')) {
          const { error: updateError } = await P.client.from('site_content')
            .update({ is_published: !row.is_published }).eq('id', row.id);
          if (updateError) P.setMessage('#admin-message', updateError.message, 'error');
          else { P.setMessage('#admin-message', row.is_published ? 'Se guardó como borrador.' : 'Contenido publicado.', 'success'); await loadRows(); }
        } else if (button.hasAttribute('data-content-delete')) {
          if (!confirm('¿Eliminar este contenido? Esta acción no se puede deshacer.')) return;
          const { error: deleteError } = await P.client.from('site_content').delete().eq('id', row.id);
          if (deleteError) P.setMessage('#admin-message', deleteError.message, 'error');
          else { P.setMessage('#admin-message', 'Contenido eliminado.', 'success'); if (editingId === row.id) resetForm(); await loadRows(); }
        }
      });

      renderFields(section.value);
      await loadRows();
    } catch (error) {
      P.setMessage('#admin-message', error.message, 'error');
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
