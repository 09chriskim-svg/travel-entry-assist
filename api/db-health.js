import { createClient } from "@supabase/supabase-js";

function safeDiagnosticMessage(value) {
  return String(value || "No provider message")
    .replace(/https?:\/\/\S+/gi, "[redacted-url]")
    .replace(/sb_(?:secret|publishable)_[A-Za-z0-9_-]+/g, "[redacted-key]")
    .replace(/Bearer\s+\S+/gi, "Bearer [redacted]")
    .slice(0, 180);
}

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  res.setHeader("Cache-Control", "no-store");

  const missing = [];
  if (!process.env.SUPABASE_URL) missing.push("SUPABASE_URL");
  if (!process.env.SUPABASE_SECRET_KEY) missing.push("SUPABASE_SECRET_KEY");

  if (missing.length) {
    return res.status(503).json({
      ok: false,
      database: "not_configured",
      diagnostic: "missing_environment_variables",
      missing
    });
  }

  try {
    const supabase = createClient(
      process.env.SUPABASE_URL,
      process.env.SUPABASE_SECRET_KEY,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
          detectSessionInUrl: false
        }
      }
    );

    const { error } = await supabase
      .from("applications")
      .select("id", { head: true })
      .limit(1);

    if (error) {
      return res.status(503).json({
        ok: false,
        database: "unavailable",
        diagnostic: "table_access_failed",
        provider_code: error.code || "not_provided",
        provider_message: safeDiagnosticMessage(error.message)
      });
    }

    return res.status(200).json({
      ok: true,
      database: "connected",
      check: "read-only"
    });
  } catch (error) {
    return res.status(503).json({
      ok: false,
      database: "unavailable",
      diagnostic: "connection_initialization_failed",
      error_type: error?.name || "Error",
      error_message: safeDiagnosticMessage(error?.message)
    });
  }
}
