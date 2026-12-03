import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};

Deno.serve(async request => {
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

    const { entry_id: entryId } = await request.json();
    if (typeof entryId !== "string") return json({ error: "entry_id is required" }, 400);
    const { data: entry } = await supabase.from("pushup_entries")
      .select("id,user_id,reps,notification_sent_at")
      .eq("id", entryId).eq("user_id", user.id).maybeSingle();
    if (!entry) return json({ error: "Workout not found" }, 404);
    if (entry.notification_sent_at) return json({ success: true, duplicate: true, sent: 0 });

    // Claim this entry before sending so a user cannot repeatedly broadcast the same workout.
    const { data: claimed, error: claimError } = await supabase.from("pushup_entries")
      .update({ notification_sent_at: new Date().toISOString() })
      .eq("id", entryId).is("notification_sent_at", null).select("id").maybeSingle();
    if (claimError) throw claimError;
    if (!claimed) return json({ success: true, duplicate: true, sent: 0 });

    const serviceAccountText = Deno.env.get("FIREBASE_SERVICE_ACCOUNT");
    if (!serviceAccountText) return json({ error: "FIREBASE_SERVICE_ACCOUNT is not configured" }, 503);
    const serviceAccount = JSON.parse(serviceAccountText);
    const firebaseToken = await createFirebaseAccessToken(serviceAccount);

    const { data: subscriptions, error } = await supabase.from("push_subscriptions")
      .select("id,token").neq("user_id", user.id);
    if (error) throw error;
    if (!subscriptions?.length) return json({ success: true, sent: 0 });

    const title = "تمرین جدید در گروه";
    const body = profile.display_name + " " + entry.reps + " شنا ثبت کرد 💪";
    const endpoint = "https://fcm.googleapis.com/v1/projects/" + serviceAccount.project_id + "/messages:send";

    const results = await Promise.all(subscriptions.map(async subscription => {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { Authorization: "Bearer " + firebaseToken, "Content-Type": "application/json" },
        body: JSON.stringify({ message: {
          token: subscription.token, notification: { title, body },
          webpush: {
            notification: { icon: "https://ramtinvedadi.github.io/push-up-bros/icons/icon.svg", badge: "https://ramtinvedadi.github.io/push-up-bros/icons/icon.svg" },
            fcm_options: { link: "https://ramtinvedadi.github.io/push-up-bros/" }
          }
        } })
      });
      const result = await response.json().catch(() => ({}));
      return { id: subscription.id, ok: response.ok, result };
    }));

    const invalidIds = results.filter(result => {
      const details = result.result?.error?.details || [];
      return details.some((detail: any) => detail.errorCode === "UNREGISTERED") || result.result?.error?.status === "NOT_FOUND";
    }).map(result => result.id);
    if (invalidIds.length) await supabase.from("push_subscriptions").delete().in("id", invalidIds);

    return json({ success: true, sent: results.filter(result => result.ok).length, failed: results.filter(result => !result.ok).length });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Unexpected error" }, 500);
  }
});

async function createFirebaseAccessToken(serviceAccount: { client_email: string; private_key: string }) {
  const now = Math.floor(Date.now() / 1000);
  const header = encodeBase64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = encodeBase64Url(JSON.stringify({
    iss: serviceAccount.client_email,
    scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token",
    iat: now, exp: now + 3600
  }));
  const unsignedToken = header + "." + claim;
  const privateKey = serviceAccount.private_key.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g, "");
  const keyBytes = Uint8Array.from(atob(privateKey), character => character.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", keyBytes, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(unsignedToken));
  const assertion = unsignedToken + "." + encodeBytesBase64Url(new Uint8Array(signature));
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion })
  });
  const result = await response.json();
  if (!response.ok || !result.access_token) throw new Error("Firebase authentication failed: " + JSON.stringify(result));
  return result.access_token as string;
}

function encodeBase64Url(value: string) { return btoa(value).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_"); }
function encodeBytesBase64Url(value: Uint8Array) { return encodeBase64Url(String.fromCharCode(...value)); }
function json(value: unknown, status = 200) {
  return new Response(JSON.stringify(value), { status, headers: { ...cors, "Content-Type": "application/json" } });
}