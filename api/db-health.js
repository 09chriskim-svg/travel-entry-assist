import { createClient } from "@supabase/supabase-js";

// Server-only, read-only connectivity check.
// Never return database records or configuration values to the caller.
export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  res.setHeader("Cache-Control", "no-store");

  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseSecretKey = process.env.SUPABASE_SECRET_KEY;

  if (!supabaseUrl || !supabaseSecretKey) {
    return res.status(503).json({
      ok: false,
      database: "not_configured"
    });
  }

  try {
    const supabase = createClient(supabaseUrl, supabaseSecretKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
        detectSessionInUrl: false
      }
    });

    // HEAD + limit(1): verify access without retrieving customer data.
    const { error } = await supabase
      .from("applications")
      .select("id", { head: true })
      .limit(1);

    if (error) {
      // Do not expose provider error details or database metadata.
      return res.status(503).json({
        ok: false,
        database: "unavailable"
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
      database: "unavailable"
    });
  }
}
