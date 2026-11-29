import { createClient } from "npm:@supabase/supabase-js@2";
import nodemailer from "npm:nodemailer@^9";

const corsHeaders = {
  "Access-Control-Allow-Origin": "https://ieeepesuncp.github.io",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const escapeHtml = (value: unknown) =>
  String(value ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[ch] as string);

const safeFilePart = (value: string) =>
  value.replace(/[^a-zA-Z0-9_-]/g, "-").slice(0, 80) || "certificado";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") return json({ error: "Método no permitido." }, 405);

  try {
    const authorization = req.headers.get("Authorization") || "";
    const token = authorization.replace(/^Bearer\s+/i, "");
    if (!token || token === authorization) {
      return json({ error: "Debes iniciar sesión como administrador." }, 401);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const publishableKeys = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") || "{}");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || publishableKeys.default;
    if (!supabaseUrl || !anonKey) throw new Error("Falta la configuración interna de Supabase.");

    const supabase = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: authData, error: authError } = await supabase.auth.getUser(token);
    if (authError || !authData.user) return json({ error: "La sesión no es válida. Inicia sesión de nuevo." }, 401);

    const { data: adminProfile, error: adminError } = await supabase
      .from("profiles").select("role").eq("id", authData.user.id).single();
    if (adminError || adminProfile?.role !== "admin") {
      return json({ error: "Solo los administradores pueden enviar certificados." }, 403);
    }

    const body = await req.json().catch(() => ({}));
    const certificateId = String(body?.certificateId || "");
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(certificateId)) {
      return json({ error: "Identificador de certificado no válido." }, 400);
    }

    const { data: cert, error: certError } = await supabase
      .from("certificates")
      .select("id,owner_id,recipient_email,full_name,title,event_name,issued_at,verification_code,storage_path,status")
      .eq("id", certificateId).single();
    if (certError || !cert) return json({ error: "No se encontró el certificado." }, 404);
    if (cert.status !== "valid") return json({ error: "Este certificado está revocado y no se puede enviar." }, 409);

    const recipientEmail = String(cert.recipient_email || "").trim().toLowerCase();
    if (!recipientEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipientEmail)) {
      return json({ error: "El certificado no tiene un correo destinatario válido." }, 422);
    }

    const { data: pdfFile, error: downloadError } = await supabase.storage
      .from("certificados").download(cert.storage_path);
    if (downloadError || !pdfFile) return json({ error: "No se pudo recuperar el PDF privado del certificado." }, 500);

    const pdfBytes = new Uint8Array(await pdfFile.arrayBuffer());
    if (!pdfBytes.length || pdfBytes.length > 18 * 1024 * 1024) {
      return json({ error: "El PDF está vacío o supera el tamaño permitido para adjuntarlo." }, 413);
    }

    const smtpUsername = Deno.env.get("SMTP_USERNAME");
    const smtpPassword = Deno.env.get("SMTP_PASSWORD");
    const sender = Deno.env.get("SMTP_FROM") || `"IEEE PES UNCP" <${smtpUsername || ""}>`;
    if (!smtpUsername || !smtpPassword) {
      return json({ error: "Falta configurar SMTP_USERNAME y SMTP_PASSWORD en los secretos de la función." }, 503);
    }

    const transporter = nodemailer.createTransport({
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      auth: { user: smtpUsername, pass: smtpPassword },
      connectionTimeout: 15000,
      greetingTimeout: 15000,
      socketTimeout: 30000,
      disableFileAccess: true,
      disableUrlAccess: true,
    });

    const fullName = String(cert.full_name || "participante");
    const eventName = String(cert.event_name || "actividad IEEE PES UNCP").replace(/[\r\n]+/g, " ").trim();
    const title = String(cert.title || "certificado de participación");
    const code = String(cert.verification_code || "");
    const verifyUrl = `https://ieeepesuncp.github.io/ieee-pes-uncp/verificar.html?code=${encodeURIComponent(code)}`;
    const filename = `Certificado-${safeFilePart(code)}.pdf`;

    await transporter.sendMail({
      from: sender,
      to: recipientEmail,
      subject: `Tu certificado de ${eventName} | IEEE PES UNCP`,
      text: `Estimado/a ${fullName}:

Te enviamos tu certificado de IEEE PES UNCP.

Evento o actividad: ${eventName}
Certificado: ${title}
Fecha de emisión: ${cert.issued_at}

Adjuntamos el certificado en PDF con su código QR de verificación.
También puedes verificarlo aquí: ${verifyUrl}

¡Gracias por participar!

IEEE PES UNCP
Universidad Nacional del Centro del Perú`,
      html: `<!doctype html><html lang="es"><body style="margin:0;padding:24px;background:#f4f7f6;font-family:Arial,sans-serif;color:#20312b">
        <div style="max-width:620px;margin:0 auto;background:#fff;border:1px solid #dce6e1;border-radius:12px;overflow:hidden">
          <div style="padding:22px 26px;background:#0e6b4a;color:#fff"><h2 style="margin:0;font-size:21px">IEEE PES UNCP</h2><p style="margin:6px 0 0">Certificado emitido</p></div>
          <div style="padding:26px">
            <p>Estimado/a <strong>${escapeHtml(fullName)}</strong>:</p>
            <p>¡Felicitaciones! Te enviamos tu certificado de IEEE PES UNCP. Encontrarás el documento PDF adjunto a este correo.</p>
            <div style="padding:16px;background:#f4f7f6;border-radius:8px;margin:20px 0">
              <p style="margin:0 0 8px"><strong>Evento o actividad:</strong> ${escapeHtml(eventName)}</p>
              <p style="margin:0 0 8px"><strong>Certificado:</strong> ${escapeHtml(title)}</p>
              <p style="margin:0"><strong>Fecha de emisión:</strong> ${escapeHtml(cert.issued_at)}</p>
            </div>
            <p>El PDF incluye un código QR para comprobar la autenticidad del certificado.</p>
            <p><a href="${escapeHtml(verifyUrl)}" style="display:inline-block;padding:12px 18px;background:#0e6b4a;color:#fff;text-decoration:none;border-radius:6px">Verificar certificado</a></p>
            <p style="margin-top:28px">¡Gracias por participar!</p>
            <p><strong>IEEE PES UNCP</strong><br>Universidad Nacional del Centro del Perú</p>
          </div>
        </div></body></html>`,
      attachments: [{
        filename,
        content: pdfBytes,
        contentType: "application/pdf",
      }],
    });

    return json({ success: true, sentTo: recipientEmail, eventName });
  } catch (error) {
    console.error("send-certificate failed:", error instanceof Error ? error.message : "unknown error");
    return json({ error: error instanceof Error ? error.message : "No se pudo enviar el correo." }, 500);
  }
});
