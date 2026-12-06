import {sessionClient} from "@/lib/supabase";
import {accountContactEmail} from "@/lib/auth-contact";
import {z} from "zod";

export const runtime="nodejs";
export const dynamic="force-dynamic";

const archive=z.object({
 schema_version:z.literal(1),
 scope:z.literal("first-party-app-records"),
 profiles:z.array(z.record(z.string(),z.unknown())),
 profile_aliases:z.array(z.record(z.string(),z.unknown())),
 marketing_preferences:z.object({email_opt_in:z.boolean(),consent_updated_at:z.string().nullable()}),
 profile_links:z.array(z.record(z.string(),z.unknown())),
 gallery_metadata:z.array(z.record(z.string(),z.unknown())),
 media_folders:z.array(z.record(z.string(),z.unknown())),
 entitlement_grants:z.array(z.record(z.string(),z.unknown())),
 premium_live_checkout_metadata:z.array(z.record(z.string(),z.unknown())),
 premium_live_customer_reference:z.array(z.record(z.string(),z.unknown())),
 account_restrictions:z.array(z.record(z.string(),z.unknown())),
 moderation_appeals:z.array(z.record(z.string(),z.unknown())),
 privacy_requests:z.array(z.record(z.string(),z.unknown())),
 account_notifications:z.array(z.record(z.string(),z.unknown())),
 discord_presence:z.unknown(),
 newsletter:z.record(z.string(),z.unknown()),
});

function unavailable(status:number){
 return Response.json({error:"Archive unavailable. Sign in with a verified account or request a reviewed full export."},
  {status,headers:{"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
}

export async function GET(){
 try{
  const client=await sessionClient();
  const {data:identity,error:authError}=await client.auth.getUser();
  if(authError||!identity.user?.email_confirmed_at)return unavailable(401);

  // The database RPC independently checks auth.uid() and verifies the active
  // Supabase Auth session, including for otherwise restricted users.
  const [{data,error},{data:discordPresence,error:presenceError},{data:newsletter,error:newsletterError}]=await Promise.all([
   client.rpc("my_extended_account_archive"),
   client.rpc("discord_presence_export"),
   client.rpc("newsletter_get_my_account_archive"),
  ]);
  const combined=data&&typeof data==="object"&&!Array.isArray(data)
   ? {...(data as Record<string,unknown>),discord_presence:discordPresence,newsletter}
   : data;
  const result=archive.safeParse(combined);
  if(error||presenceError||newsletterError||!result.success)return unavailable(503);

  const payload={
   generated_at:new Date().toISOString(),
   account:{id:identity.user.id,email:accountContactEmail(identity.user),
    created_at:identity.user.created_at,
    email_confirmed_at:identity.user.email_confirmed_at},
   ...result.data,
   limitations:[
    "This is a first-party app record archive, not a complete statutory data export.",
    "Private Storage file bytes, historical analytics, billing processor records, and third-party processor data are not included.",
    "Newsletter contacts held by a connected marketing provider are provider-side records and may require a separate provider export or deletion request.",
    "Request a reviewed complete export through /account/data for these remaining categories."
   ]
  };
  return new Response(JSON.stringify(payload,null,2),{status:200,headers:{
   "Content-Type":"application/json; charset=utf-8",
   "Content-Disposition":'attachment; filename="snoozer-app-data-archive.json"',
   "Cache-Control":"private, no-store, max-age=0",
   "X-Content-Type-Options":"nosniff",
   "Referrer-Policy":"no-referrer",
  }});
 }catch{return unavailable(503);}
}
