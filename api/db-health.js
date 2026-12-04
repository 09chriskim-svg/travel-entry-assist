import { createClient } from "@supabase/supabase-js";

// Server-only, read-only connectivity check.
// Never return database records, secrets, or raw provider errors.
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

    // HEAD + limit(1): verify table access without retrieving customer data.
    const { error } = await supabase
      .from("applications")
      .select("id", { head: true })
      .limit(1);

    if (error) {
      // Error code is useful for diagnosis and does not expose secrets or records.
      return res.status(503).json({
        ok: false,
        database: "unavailable",
        diagnostic: "table_access_failed",
        provider_code: error.code || "unknown"
      });
    }

    return res.status(200).json({
      ok: true,
      database: "connected",
      check: "read-only"
    });
  } catch {
    return res.status(503).json({
      ok: false,
      database: "unavailable",
      diagnostic: "connection_initialization_failed"
    });
  }
}
