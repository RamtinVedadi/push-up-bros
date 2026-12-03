import { createClient } from "npm:@supabase/supabase-js@2";
import { cert, getApps, initializeApp } from "npm:firebase-admin/app";
import { getMessaging } from "npm:firebase-admin/messaging";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const authorization = request.headers.get("Authorization");
    if (!authorization) return json({ error: "Unauthorized" }, 401);
    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const accessToken = authorization.replace(/^Bearer\s+/i, "");
    const { data: { user }, error: authError } = await supabase.auth.getUser(accessToken);
    if (authError || !user) return json({ error: "Unauthorized" }, 401);
    const { data: profile } = await supabase.from("profiles").select("display_name,is_active").eq("id", user.id).single();
    if (!profile?.is_active) return json({ error: "Inactive account" }, 403);
    const serviceAccountText = Deno.env.get("FIREBASE_SERVICE_ACCOUNT");
    if (!serviceAccountText) return json({ error: "FIREBASE_SERVICE_ACCOUNT is not configured" }, 503);
    const serviceAccount = JSON.parse(serviceAccountText);
    const app = getApps()[0] || initializeApp({ credential: cert(serviceAccount) });
    const { data: subscriptions, error } = await supabase.from("push_subscriptions").select("id,token,user_id").neq("user_id", user.id);
    if (error) throw error;
    if (!subscriptions?.length) return json({ success: true, sent: 0 });
    const payload = await request.json().catch(() => ({}));
    const title = typeof payload.title === "string" ? payload.title.slice(0, 100) : "تمرین جدید در گروه";
    const body = typeof payload.body === "string" ? payload.body.slice(0, 180) : profile.display_name + " تمرین جدید ثبت کرد 💪";
    const response = await getMessaging(app).sendEachForMulticast({
      tokens: subscriptions.map(item => item.token), notification: { title, body },
      webpush: { notification: { icon: "/push-up-bros/icons/icon-192.png", badge: "/push-up-bros/icons/icon-192.png" }, fcmOptions: { link: "https://ramtinvedadi.github.io/push-up-bros/" } }
    });
    const invalidTokens = subscriptions.filter((_item, index) => !response.responses[index].success && ["messaging/registration-token-not-registered", "messaging/invalid-registration-token"].includes(response.responses[index].error?.code || "")).map(item => item.id);
    if (invalidTokens.length) await supabase.from("push_subscriptions").delete().in("id", invalidTokens);
    return json({ success: true, sent: response.successCount, failed: response.failureCount });
  } catch (error) { return json({ error: error instanceof Error ? error.message : "Unexpected error" }, 500); }
});
function json(value: unknown, status = 200) { return new Response(JSON.stringify(value), { status, headers: { ...cors, "Content-Type": "application/json" } }); }