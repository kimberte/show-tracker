import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { sendWebPush, pushConfigured } from "@/lib/push";
import { Resend } from "resend";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const expertTitles=["MobLand","Crystal Lake","Dark Matter","From","The Diplomat","Slow Horses","VisionQuest","The Lowdown","Abbott Elementary","Tulsa King"];
const premium=/apple tv|hbo|max|prime video|amazon|paramount|showtime|netflix|fx|hulu|disney|amc|starz/i;
const scripted=/drama|comedy|thriller|crime|science-fiction|fantasy|mystery|horror|action/i;
const excluded=/game show|talk show|news|reality|sports|variety|documentary|lifestyle/i;
type Show={id:number;name:string;genres?:string[];language?:string;image?:{medium?:string;original?:string};webChannel?:{name?:string};network?:{name?:string};rating?:{average?:number};status?:string};
function qualify(s:Show){const genres=(s.genres||[]).join(" ");return s.id&&s.language==="English"&&s.image?.medium&&scripted.test(genres)&&!excluded.test(genres)&&s.status==="Running";}
function escapeHtml(value:string){return value.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]||c));}
function recommendationEmail(shows:Show[], includeExperts:boolean){
 const cards=shows.map(s=>{
  const url="https://www.mytvtracker.app/show/"+s.id;
  const poster=s.image?.medium;
  const image=poster?.startsWith("https://")?'<td width="76" valign="top" style="padding-right:14px"><img src="'+escapeHtml(poster)+'" width="76" height="107" alt="" style="display:block;border-radius:8px"></td>':"";
  return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:12px;background:#fff;border:1px solid #e7e9ee;border-radius:12px"><tr><td style="padding:14px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>'+image+'<td valign="middle"><a href="'+url+'" style="font-size:18px;font-weight:800;color:#151820;text-decoration:none">'+escapeHtml(s.name)+'</a><div style="font-size:13px;color:#68707e;margin-top:6px">'+escapeHtml((s.genres||[]).join(" · "))+'</div><a href="'+url+'" style="display:inline-block;margin-top:8px;font-weight:700;color:#151820">View show →</a></td></tr></table></td></tr></table>';
 }).join("");
 const experts=includeExperts?'<div style="background:#fff;border:1px solid #e7e9ee;border-radius:12px;padding:18px;margin-top:16px"><div style="font-size:12px;font-weight:800;color:#a65c00;text-transform:uppercase">Expert Picks</div><p style="font-size:15px;color:#151820">Discover our latest handpicked series, refreshed weekly.</p><a href="https://www.mytvtracker.app/#expert-picks-heading" style="color:#151820;font-weight:800">Explore Expert Picks →</a></div>':"";
 return '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1.0"><meta name="color-scheme" content="light"></head><body style="margin:0;background:#f4f5f7;color:#151820;font-family:Arial,Helvetica,sans-serif"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px"><tr><td style="font-size:12px;font-weight:900;letter-spacing:2px;padding:0 4px 14px">MY TV TRACKER <span style="color:#f59e0b">●</span></td></tr><tr><td style="background:#151820;color:#fff;padding:24px;border-radius:16px"><div style="font-size:12px;color:#f59e0b;font-weight:800;letter-spacing:1px">WEEKLY WATCHLIST</div><h1 style="font-size:26px;margin:8px 0">Find your next favourite show</h1><p style="color:#c9ced8;line-height:1.5;margin:0">Fresh ideas for your watchlist from My TV Tracker.</p></td></tr><tr><td style="padding-top:20px">'+(cards?'<h2 style="font-size:18px;margin:0 0 12px">Recommended for you</h2>'+cards:"")+experts+'<a href="https://www.mytvtracker.app/discover" style="display:block;background:#f59e0b;text-align:center;border-radius:9px;padding:14px;margin-top:20px;color:#151820;text-decoration:none;font-weight:900">DISCOVER SHOWS</a></td></tr><tr><td style="padding:24px 4px;font-size:12px;color:#68707e;line-height:1.6">You are receiving this because daily email and weekly show recommendations or Expert Picks are enabled. <a href="https://www.mytvtracker.app/settings/notifications" style="color:#68707e">Manage notification preferences</a>.</td></tr></table></td></tr></table></body></html>';
}
export async function GET(request:Request){
 if(!process.env.CRON_SECRET||request.headers.get("authorization")!=="Bearer "+process.env.CRON_SECRET)return NextResponse.json({error:"Unauthorized"},{status:401});
 if(!process.env.SUPABASE_SERVICE_ROLE_KEY)return NextResponse.json({error:"Database unavailable"},{status:503});
 const canPush=pushConfigured();
 const resend=process.env.RESEND_API_KEY&&process.env.EMAIL_FROM?new Resend(process.env.RESEND_API_KEY):null;
 const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.SUPABASE_SERVICE_ROLE_KEY!,{auth:{autoRefreshToken:false,persistSession:false}});
 const {data:prefs,error}=await db.from("notification_preferences").select("user_id,email_daily,weekly_recommendations,weekly_expert_picks").or("weekly_recommendations.eq.true,weekly_expert_picks.eq.true");
 if(error)return NextResponse.json({error:error.message},{status:500});
 const date=new Date().toISOString().slice(0,10);
 const week=date.slice(0,10);
 let sent=0,skipped=0,emailSent=0,emailFailed=0;
 // Fetch a shared pool once; the personal ranking is per-user and excludes their tracked shows.
 let pool:Show[]=[];
 try{const r=await fetch("https://api.tvmaze.com/schedule/full",{next:{revalidate:3600},signal:AbortSignal.timeout(12000)});if(r.ok){const episodes=await r.json();const seen=new Set<number>();for(const ep of episodes){const s=ep?.show||ep?._embedded?.show;if(s&&qualify(s)&&!seen.has(s.id)){seen.add(s.id);pool.push(s);}}}}catch{}
 const experts=expertTitles.filter(n=>pool.some(s=>s.name.toLowerCase()===n.toLowerCase()));
 for(const pref of prefs||[]){
  const {data:subs}=await db.from("push_subscriptions").select("endpoint,p256dh,auth").eq("user_id",pref.user_id);

  const {data:tracked}=await db.from("tracked_shows").select("show:shows(tvmaze_id)").eq("user_id",pref.user_id);
  const ids=new Set((tracked||[]).map((r:any)=>Number(r.show?.tvmaze_id)).filter(Boolean));
  const {data:dismissals}=await db.from("recommendation_dismissals").select("tvmaze_show_id").eq("user_id",pref.user_id);
  const dismissed=new Set((dismissals||[]).map(r=>Number(r.tvmaze_show_id)));
  const {data:delivered}=await db.from("notification_deliveries").select("delivery_key").eq("user_id",pref.user_id).like("delivery_key","weekly:%:"+week);
  const done=new Set((delivered||[]).map(r=>r.delivery_key));
  let genres=new Set<string>();
  if(pref.weekly_recommendations&&ids.size){
   const selected=pool.filter(s=>ids.has(s.id));
   for(const s of selected)for(const g of s.genres||[])genres.add(g);
  }
  const recommendations=pool.filter(s=>!ids.has(s.id)&&!dismissed.has(s.id)&&!expertTitles.some(n=>n.toLowerCase()===s.name.toLowerCase())).map(s=>({s,score:(s.genres||[]).filter(g=>genres.has(g)).length*30+(premium.test([s.network?.name,s.webChannel?.name].join(" "))?15:0)+(s.rating?.average||0)})).sort((a,b)=>b.score-a.score).slice(0,3).map(x=>x.s.name);
  const messages:Array<{kind:string;title:string;body:string;url:string}>=[];
  if(pref.weekly_recommendations&&ids.size&&recommendations.length)messages.push({kind:"personal",title:"Shows we recommend for you",body:recommendations.join(" · ")+" — See all your recommendations and dismiss any you’re not interested in.",url:"/discover"});
  if(pref.weekly_expert_picks&&experts.length)messages.push({kind:"experts",title:"What our experts are watching",body:experts.slice(0,3).join(" · "),url:"/"});
  // Only email verified recipients who enabled both email and the relevant recommendation preference.
  if(resend&&pref.email_daily){
   const key="weekly:email:"+pref.user_id+":"+week;
   const personal=pref.weekly_recommendations&&ids.size?recommendations.map(name=>pool.find(s=>s.name===name)).filter((s):s is Show=>!!s):[];
   if(!done.has(key)&&(personal.length||pref.weekly_expert_picks)){
    try{
     const {data:authData}=await db.auth.admin.getUserById(pref.user_id);
     const user=authData.user;
     if(user?.email&&user.email_confirmed_at){
      const result=await resend.emails.send({from:process.env.EMAIL_FROM!,to:user.email,subject:"Your weekly TV recommendations | My TV Tracker",html:recommendationEmail(personal,!!pref.weekly_expert_picks)},{idempotencyKey:key});
      if(result.error)emailFailed++;
      else{await db.from("notification_deliveries").insert({user_id:pref.user_id,delivery_key:key,kind:"daily",episode_id:null});emailSent++;}
     }
    }catch{emailFailed++;}
   }
  }
  if(!canPush||!subs?.length){skipped++;continue;}
  for(const m of messages){
   const key="weekly:"+m.kind+":"+pref.user_id+":"+week;
   if(done.has(key))continue;
   let deliveredCount=0;
   for(const sub of subs){try{await sendWebPush(sub,{title:m.title,body:m.body,url:m.url,tag:"weekly-"+m.kind+"-"+week});deliveredCount++}catch(e:any){if(e?.statusCode===404||e?.statusCode===410)await db.from("push_subscriptions").delete().eq("endpoint",sub.endpoint)}}
   if(deliveredCount){await db.from("notification_deliveries").insert({user_id:pref.user_id,delivery_key:key,kind:"daily",episode_id:null});sent++;}
  }
 }
 return NextResponse.json({sent,skipped,emailSent,emailFailed});
}
