import { createClient } from "npm:@supabase/supabase-js@2";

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

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") return json({ error: "Método no permitido." }, 405);

  try {
    const body = await req.json().catch(() => ({}));
    const code = String(body?.code || "").trim().toUpperCase();

    // Se aceptan ambos formatos: códigos históricos de 32 caracteres y los nuevos códigos cortos de 12.
    // El código siempre se consulta completo en la tabla; el QR y la verificación pública usan el mismo valor.
    if (!/^PES-(?:[A-F0-9]{12}|[A-F0-9]{32})$/.test(code)) {
      return json({ error: "Código de verificación no válido." }, 400);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    // Supabase proporciona SERVICE_ROLE_KEY en el entorno de Edge Functions.
    // La clave privilegiada se usa solo en el servidor; nunca se envía al navegador.
    const privilegedKey =
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ||
      Deno.env.get("SUPABASE_SECRET_KEY");

    if (!supabaseUrl || !privilegedKey) {
      console.error("Falta SUPABASE_URL o una clave privilegiada para firmar descargas.");
      return json({ error: "El servicio de descarga no está configurado." }, 503);
    }

    const supabase = createClient(supabaseUrl, privilegedKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: cert, error: certError } = await supabase
      .from("certificates")
      .select("storage_path,status,verification_code")
      .eq("verification_code", code)
      .maybeSingle();

    if (certError) {
      console.error("No se pudo consultar el certificado:", certError.message);
      return json({ error: "No se pudo consultar el certificado." }, 500);
    }
    if (!cert) return json({ error: "No se encontró un certificado con ese código." }, 404);
    if (cert.status !== "valid") {
      return json({ error: "El certificado está revocado y no se permite descargarlo." }, 409);
    }

    const filename = `Certificado-${code}.pdf`;
    const { data: signedFile, error: signedError } = await supabase.storage
      .from("certificados")
      .createSignedUrl(cert.storage_path, 600, { download: filename });

    if (signedError || !signedFile?.signedUrl) {
      console.error("No se pudo crear el enlace firmado:", signedError?.message || "URL no disponible");
      return json({ error: "No se pudo preparar la descarga del PDF." }, 500);
    }

    return json({
      downloadUrl: signedFile.signedUrl,
      expiresIn: 600,
    });
  } catch (error) {
    console.error("download-certificate failed:", error instanceof Error ? error.message : "unknown error");
    return json({ error: "No se pudo preparar la descarga del certificado." }, 500);
  }
});
