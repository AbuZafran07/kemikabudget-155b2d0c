// Kirim email pengingat batas laporan realisasi CA milik user yang sedang login.
// Dipanggil aplikasi setelah generate_my_ca_reminders() membuat pengingat baru.
// Body: { ids: string[] } — hanya notifikasi milik pemanggil, jenis ca_reminder, yang belum di-email.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { getCorsHeaders, isValidUUID, isValidEmail } from "../_shared/cors.ts";

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));

Deno.serve(async (req) => {
  const cors = getCorsHeaders(req.headers.get("origin"));
  const requested = req.headers.get("access-control-request-headers");
  if (requested) cors["Access-Control-Allow-Headers"] = requested;
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return json({ success: false, error: "Method not allowed" }, 405);

  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    const auth = req.headers.get("Authorization") || "";
    const jwt = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
    if (!jwt) return json({ success: false, error: "Unauthorized" }, 401);
    const { data: authData } = await admin.auth.getUser(jwt);
    const caller = authData?.user;
    if (!caller) return json({ success: false, error: "Unauthorized" }, 401);

    const body = await req.json().catch(() => ({}));
    const ids: string[] = Array.isArray(body?.ids) ? body.ids.filter((x: unknown) => typeof x === "string" && isValidUUID(x)).slice(0, 20) : [];
    if (ids.length === 0) return json({ success: true, sent: 0 });

    const { data: rows } = await admin
      .from("user_notifications")
      .select("id, title, body, link")
      .in("id", ids)
      .eq("user_id", caller.id)
      .eq("kind", "ca_reminder")
      .is("emailed_at", null);
    if (!rows || rows.length === 0) return json({ success: true, sent: 0 });

    const apiKey = Deno.env.get("RESEND_API_KEY");
    const { data: profile } = await admin.from("profiles").select("email, full_name").eq("id", caller.id).maybeSingle();
    if (!apiKey || !profile?.email || !isValidEmail(profile.email)) {
      return json({ success: false, error: "Email service not configured or email unavailable" });
    }

    const origin = req.headers.get("origin") || "";
    const appUrl = Deno.env.get("APP_URL") || (origin.startsWith("https://") ? origin : "");
    const items = rows.map((r) => `
      <tr><td style="padding:12px;border-bottom:1px solid #e0e0e0">
        <strong>${escapeHtml(r.title)}</strong><br/>
        <span style="color:#555">${escapeHtml(r.body ?? "")}</span>
        ${appUrl && r.link ? `<br/><a href="${appUrl}${escapeHtml(r.link)}">Buka di aplikasi</a>` : ""}
      </td></tr>`).join("");
    const html = `
      <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:20px;background:#f9f9f9">
        <div style="background:#2d5a27;color:#fff;padding:20px;text-align:center;border-radius:8px 8px 0 0">
          <h2 style="margin:0">Pengingat Laporan Realisasi Cash Advance</h2>
        </div>
        <div style="background:#fff;padding:24px;border-radius:0 0 8px 8px;border:1px solid #e0e0e0">
          <p>Halo ${escapeHtml(profile.full_name ?? "")},</p>
          <table style="width:100%;border-collapse:collapse">${items}</table>
          <p style="color:#777;font-size:12px;margin-top:20px">Email otomatis dari Sistem Budget PT Kemika Karya Pratama.</p>
        </div>
      </div>`;
    const subject = rows.length === 1 ? rows[0].title : `${rows.length} pengingat laporan realisasi Cash Advance`;

    const resp = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        from: Deno.env.get("RESEND_FROM") || "PT Kemika <onboarding@resend.dev>",
        to: [profile.email], subject, html,
      }),
    });
    const ok = resp.ok;
    if (!ok) console.error("Resend error", resp.status, await resp.text());

    await admin.from("notification_logs").insert({
      request_id: null, event_type: "ca_reminder", recipients: [profile.email], subject,
      status: ok ? "sent" : "failed", error_message: ok ? null : "Email delivery failed",
      sent_at: ok ? new Date().toISOString() : null,
    });
    if (ok) await admin.from("user_notifications").update({ emailed_at: new Date().toISOString() }).in("id", rows.map((r) => r.id));
    return json({ success: ok, sent: ok ? rows.length : 0 });
  } catch (e) {
    console.error(e);
    return json({ success: false, error: "Internal server error" }, 500);
  }
});
