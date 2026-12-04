import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) {
    throw new Error(".env.local not found");
  }
  const env = {};
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    env[trimmed.slice(0, eqIdx)] = trimmed.slice(eqIdx + 1);
  }
  return env;
}

const env = loadEnvLocal();
const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceRoleKey) {
  throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local");
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const targetEmail = process.argv[2]?.trim().toLowerCase();
const role = process.argv[3] === "admin" ? "admin" : "super_admin";

const { data: usersData, error: listErr } = await supabase.auth.admin.listUsers({
  page: 1,
  perPage: 50,
});

if (listErr) {
  console.error("Failed to list auth users:", listErr.message);
  process.exit(1);
}

const users = usersData?.users ?? [];
if (!targetEmail) {
  console.log("Supabase Auth users:");
  for (const u of users) {
    console.log(`- id=${u.id} email=${u.email} confirmed=${Boolean(u.email_confirmed_at)}`);
  }
  const { data: admins } = await supabase.from("crm_admins").select("user_id, email, role");
  console.log("Current crm_admins:", admins ?? []);
  process.exit(0);
}

const match = users.find((u) => (u.email || "").toLowerCase() === targetEmail);
if (!match || !match.email) {
  console.error(`No Supabase Auth user found with email: ${targetEmail}`);
  process.exit(1);
}

const { data: inserted, error: insertErr } = await supabase
  .from("crm_admins")
  .upsert({ user_id: match.id, email: match.email, role }, { onConflict: "user_id" })
  .select("user_id, email, role, created_at")
  .single();

if (insertErr) {
  console.error("Failed to insert into crm_admins:", insertErr.message);
  process.exit(1);
}

console.log("Granted CRM admin access:", inserted);
