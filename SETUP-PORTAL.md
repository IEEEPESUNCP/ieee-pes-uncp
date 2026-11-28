# Configuración del portal privado — IEEE PES UNCP

Este proyecto mantiene la web institucional pública y agrega un portal separado para participantes y administradores. El backend está preparado para Supabase. **No está activado hasta crear el proyecto, ejecutar el SQL y pegar la URL y la clave pública del proyecto.**

## Funciones incluidas en esta versión

- Registro de participantes con correo y contraseña; se crea un perfil con rol `member`.
- Inicio de sesión y recuperación de contraseña.
- Área personal para consultar certificados asociados al correo de la cuenta.
- Descarga de PDF mediante enlaces firmados de corta duración desde almacenamiento privado.
- Verificación pública por QR o código, sin iniciar sesión. La respuesta muestra nombre completo, título, evento, fecha y estado; nunca revela la ruta ni el archivo PDF.
- Panel de administración protegido por rol `admin`.
- Alta, edición y eliminación de eventos y webinars; publicación de flyers en un bucket público.
- Emisión de certificados PDF privados, código aleatorio y QR; opción de revocar.
- Videoteca con reproductor integrado de YouTube y enlace para abrir el video en YouTube.

## 1. Crear el proyecto Supabase

1. Crea un proyecto en Supabase con una cuenta institucional administrada por el capítulo.
2. Guarda de forma segura la contraseña del proyecto y el acceso de al menos dos responsables.
3. En **SQL Editor**, abre `supabase/schema.sql`, pega su contenido y ejecútalo completo.
4. La conexión de este paquete ya está preconfigurada con la Project URL del proyecto IEEE PES UNCP y la clave pública `sb_publishable_`. La URL debe ser la dirección base `https://zuhbspyktapmjjvtsnun.supabase.co`, sin `/rest/v1/`.
5. No sustituyas la clave pública por una clave secreta. La clave `sb_publishable_` está diseñada para el navegador y debe usarse junto con las políticas RLS. Nunca coloques `sb_secret_` ni `service_role` en archivos del sitio, GitHub o el navegador.

## 2. Configurar autenticación por correo

En **Authentication → URL Configuration**:

- Define como Site URL la URL pública final del sitio.
- Añade como Redirect URL la URL del sitio y `http://localhost:8000/**` para pruebas locales.
- Activa la confirmación de correo electrónico para que las cuentas verifiquen su dirección.

Ejemplo de URL de GitHub Pages: `https://USUARIO.github.io/ieee-pes-uncp/`. Sustituye `USUARIO` por la cuenta que publicará el repositorio.

## 3. Crear la primera cuenta administradora

1. Ejecuta el SQL y configura `js/supabase-config.js`.
2. Abre `acceso.html`, crea una cuenta con el correo institucional que será administrador.
3. Confirma el correo desde el mensaje que envía Supabase e inicia sesión una vez.
4. En Supabase → SQL Editor ejecuta, sustituyendo el correo:

```sql
update public.profiles
set role = 'admin'
where email = 'correo-institucional@uncp.edu.pe';
```

5. Cierra sesión y vuelve a ingresar. El portal reconocerá el rol y abrirá `admin.html`.

Para dar permisos a otra persona, esta debe crear y confirmar su cuenta. Después, un administrador autorizado repite el `UPDATE` con su correo. No se permite que un participante se otorgue permisos a sí mismo desde la web.

## 4. Flujo de participantes y certificados

1. El participante crea su cuenta en `acceso.html` con el correo que comunicará a la directiva.
2. La directiva usa **Emitir certificado privado** en `admin.html`, ingresando ese correo, el nombre tal como debe aparecer, los datos del evento y el PDF.
3. El panel carga el PDF al bucket privado `certificados`, crea en la base de datos un código aleatorio de 128 bits y genera un QR que apunta a `verificar.html?code=...`. El QR se descarga como PNG. Para que quede impreso dentro del PDF, incorpóralo al archivo del certificado antes de distribuirlo; esta primera versión no altera el PDF original.
4. El participante inicia sesión en `mis-certificados.html` y descarga su PDF mediante un enlace temporal.
5. Cualquier persona puede escanear el QR o ingresar el código en `verificar.html`. La ficha pública muestra el nombre completo, el título, el evento, la fecha y el estado válido/revocado. No permite obtener el PDF.
6. La directiva puede revocar un certificado desde el panel. La consulta pública cambiará su estado.

El registro avisa que el nombre completo será visible al verificar públicamente un certificado. La directiva debe informar este tratamiento al recopilar datos de participantes y emitir certificados.

## 5. Publicar y probar

Para probar en local, desde la carpeta del proyecto ejecuta:

```bash
python -m http.server 8000
```

Abre `http://localhost:8000`. Prueba registro, confirmación de correo, login, panel de administración, carga de flyer, emisión de certificado, descarga desde la cuenta, QR y revocación.

Para publicar en GitHub Pages:

1. Crea un repositorio público llamado `ieee-pes-uncp`.
2. Sube el contenido de esta carpeta (no la carpeta contenedora `web-ieee-pes-uncp` si quieres que `index.html` quede en la raíz del repositorio).
3. En **Settings → Pages**, selecciona despliegue desde la rama `main`, carpeta `/ (root)`.
4. Configura en Supabase la URL pública y el callback de GitHub Pages.
5. Abre la URL publicada y repite la prueba de acceso y verificación.

## Seguridad y límites de esta primera entrega

- No se incluyen credenciales reales ni proyecto Supabase conectado.
- La clave pública de Supabase se utiliza junto con políticas RLS; nunca se debe introducir `service_role` en el frontend.
- Los certificados son privados en Storage; la función `verify_certificate` solo devuelve los campos públicos aprobados.
- Las cuentas nuevas reciben el rol `member`, excepto `ieeepesuncp2025@gmail.com`, que se asigna como administrador inicial mediante el trigger del esquema. Los demás administradores se autorizan manualmente desde Supabase.
- El panel inicial administra eventos, webinars y certificados. Las secciones restantes del sitio (noticias, cursos, proyectos, junta, aliados, recursos y galería) continúan usando los archivos JSON de `data/`; aún no tienen formularios de administración dentro del panel.
- Los enlaces sociales actuales permanecen en el HTML. TikTok y el correo institucional se podrán añadir cuando el capítulo confirme las direcciones oficiales.
- El QR se genera en el navegador del administrador después de emitir el certificado. Guarda o descarga la imagen QR y añádela a la composición del PDF del certificado antes de distribuirlo, o usa el código de validación impreso.
- El sistema requiere revisión final con el proyecto Supabase real antes de emitir certificados oficiales. En particular, verifica políticas y ajustes de autenticación en el entorno desplegado.


## 6. Activar el administrador de contenido de la web

Para habilitar la edición desde el panel de Junta Directiva, Galería, Noticias, Cursos, Proyectos, Aliados, Logros y Recursos:

1. Abre el archivo `supabase/site-content.sql` de este repositorio.
2. En Supabase, entra a **SQL Editor → New query**.
3. Copia todo el contenido de ese archivo, pégalo y pulsa **Run**.
4. Espera a que Supabase indique que la consulta terminó correctamente.
5. Abre el panel `admin.html` y recarga con **Ctrl + Shift + R**.
6. Usa la nueva sección **Administrar el resto de la página**. Selecciona una categoría, completa los campos, sube imágenes si corresponde y marca **Publicar en la página web**.

La tabla nueva usa RLS: el público solo puede leer los registros publicados y únicamente administradores pueden crear, editar o eliminar contenido. Las imágenes se guardan en el bucket público `media-public`. Los eventos y webinars conservan sus formularios actuales; los videos de webinars se siguen administrando desde el módulo de webinars.
