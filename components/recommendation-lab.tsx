"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import TrackButton from "@/components/track-button";
import TvBotLoader from "@/components/tv-bot-loader";
import { getSupabase } from "@/lib/supabase";
import { trackEvent } from "@/lib/analytics";

type Show = { id:number; name:string; premiered?:string|null; genres?:string[]; summary?:string|null; language?:string|null; status?:string|null; rating?:{average?:number|null}; weight?:number; image?:{medium?:string;original?:string}|null; network?:{name?:string;country?:{name?:string}}|null; webChannel?:{name?:string;country?:{name?:string}}|null; _nextAirdate?:string|null };
const clean = (s?:string|null) => (s||"").replace(/<[^>]+>/g," ").replace(/&[^;]+;/g," ").replace(/\s+/g," ").trim();
const tokens = (s:string) => new Set(clean(s).toLowerCase().split(/[^a-z]+/).filter(w=>w.length>4&&!["about","their","these","which","after","before","where","while","there","series","story","shows","young","world","family"].includes(w)));
function rank(candidate:Show, liked:Show[]) {
 const candidateWords=tokens(candidate.summary||"");
 let best=0, reason="";
 for(const seed of liked) {
  const shared=(candidate.genres||[]).filter(g=>(seed.genres||[]).includes(g));
  const overlap=[...tokens(seed.summary||"")].filter(w=>candidateWords.has(w)).length;
  const score=shared.length*6+Math.min(overlap,4)*1.5+(seed.language===candidate.language?1:0);
  if(score>best) {best=score;reason=shared.length?shared.slice(0,2).join(" + ")+" themes":overlap?"Similar story themes":"Similar viewing interests";}
 }
 return {score:best+(candidate.rating?.average||0)*.15+(candidate.weight||0)*.002,reason};
}
const GUEST_KEY="mytvtracker:guest-swipe-v1";
const GUEST_SWIPE_LIMIT=25;
type GuestState={picks:Show[];count:number;prompted:boolean};
function readGuest():GuestState {
 try{const s=JSON.parse(localStorage.getItem(GUEST_KEY)||"{}");return {picks:Array.isArray(s.picks)?s.picks.filter((x:Show)=>Number.isInteger(x?.id)&&typeof x?.name==="string"):[],count:Number.isSafeInteger(s.count)&&s.count>=0?s.count:0,prompted:s.prompted===true};}catch{return {picks:[],count:0,prompted:false};}
}
function writeGuest(s:GuestState){localStorage.setItem(GUEST_KEY,JSON.stringify(s));}
export default function RecommendationLab({home=false}:{home?:boolean}={}) {
 const [view,setView]=useState<"grid"|"swipe">(home?"swipe":"grid");
 const [guest,setGuest]=useState<GuestState>({picks:[],count:0,prompted:false});
 const [showPrompt,setShowPrompt]=useState(false);
 const promptRef=useRef<HTMLDivElement>(null);
 useEffect(()=>{if(showPrompt)promptRef.current?.scrollIntoView({block:"center",behavior:"auto"});},[showPrompt]);
 const [authReady,setAuthReady]=useState(false);
 const [syncError,setSyncError]=useState("");
 const [syncing,setSyncing]=useState(false);
 const syncLock=useRef(false);
 const [retrySync,setRetrySync]=useState(0);
 const [allTrackedIds,setAllTrackedIds]=useState<number[]>([]);
 const [swipeBusy,setSwipeBusy]=useState(false);
 const swipeLock=useRef(false);
 const gesture=useRef<{x:number;y:number;id:number}|null>(null);
 const [drag,setDrag]=useState(0);
 const [swipeNotice,setSwipeNotice]=useState("");
 const [selected,setSelected]=useState<Show[]>([]);
 const [query,setQuery]=useState("");
 const [searchResults,setSearchResults]=useState<Show[]>([]);
 const [candidates,setCandidates]=useState<Show[]>([]);
 const [tracked,setTracked]=useState<Show[]>([]);
 const [signedIn,setSignedIn]=useState(false);
 const [loading,setLoading]=useState(true);
 const [searching,setSearching]=useState(false);
 const [error,setError]=useState("");
 const [mode,setMode]=useState<"tracked"|"pick">("pick");
 const [showMore,setShowMore]=useState(false);
 const [yearFilter,setYearFilter]=useState("all");
 const [hidden,setHidden]=useState<{id:number;name:string}[]>([]);
 const [lastHidden,setLastHidden]=useState<{id:number;name:string}|null>(null);
 const [showHidden,setShowHidden]=useState(false);
 const [feedback,setFeedback]=useState("");
 const [hiddenLoaded,setHiddenLoaded]=useState(false);
 const [refreshCycle,setRefreshCycle]=useState(0);
 useEffect(()=>{
  const refresh=()=>setGuest(readGuest());
  const onStorage=(event:StorageEvent)=>{if(event.key===GUEST_KEY||event.key===null)refresh();};
  refresh();window.addEventListener("storage",onStorage);window.addEventListener("focus",refresh);window.addEventListener("pageshow",refresh);
  return()=>{window.removeEventListener("storage",onStorage);window.removeEventListener("focus",refresh);window.removeEventListener("pageshow",refresh);};
 },[]);
 useEffect(()=>{try{const key="mytvtracker:recommendation-visits";const count=Number(localStorage.getItem(key)||"0")+1;localStorage.setItem(key,String(count));setRefreshCycle(Math.floor(count/5));}catch{}},[]);
 useEffect(()=>{try{const stored=JSON.parse(localStorage.getItem("mytvtracker:recommendation-hidden")||"[]");if(Array.isArray(stored))setHidden(stored.filter(x=>Number.isInteger(x.id)&&typeof x.name==="string"));}catch{}setHiddenLoaded(true)},[]);
 async function dismiss(show:Show) {
  const next=[...hidden.filter(x=>x.id!==show.id),{id:show.id,name:show.name}];
  setHidden(next);setLastHidden({id:show.id,name:show.name});setFeedback("");
  if(signedIn){
   const db=getSupabase();const {data:{user}}=await db.auth.getUser();
   if(user){const {error}=await db.from("recommendation_dismissals").upsert({user_id:user.id,tvmaze_show_id:show.id,show_title:show.name},{onConflict:"user_id,tvmaze_show_id"});
    if(error){setHidden(hidden);setLastHidden(null);setFeedback("Could not save your dismissal. Please try again.");}}
  }else{localStorage.setItem("mytvtracker:recommendation-hidden",JSON.stringify(next));}
 }
 async function restore(show:{id:number;name:string}) {
  const previous=hidden;setHidden(a=>a.filter(x=>x.id!==show.id));setLastHidden(null);setFeedback("");
  if(signedIn){
   const db=getSupabase();const {data:{user}}=await db.auth.getUser();
   if(user){const {error}=await db.from("recommendation_dismissals").delete().eq("user_id",user.id).eq("tvmaze_show_id",show.id);
    if(error){setHidden(previous);setFeedback("Could not restore this show. Please try again.");}}
  }else{localStorage.setItem("mytvtracker:recommendation-hidden",JSON.stringify(previous.filter(x=>x.id!==show.id)));}
 }
 useEffect(()=>{
  let active=true;
  async function load(){
   try{
    const r=await fetch("/api/discover"+(refreshCycle>0?"?refresh="+refreshCycle:""),{cache:"no-store"});
    if(!r.ok)throw new Error("Recommendations are temporarily unavailable.");
    const data=await r.json();if(active)setCandidates(Array.isArray(data)?data:[]);
   }catch(e){if(active)setError(e instanceof Error?e.message:"Could not load shows.");}
   try{
    const supabase=getSupabase();
    const {data:{user}}=await supabase.auth.getUser();
    if(user){
     if(active)setSignedIn(true);
     const {data:rows,error:dbError}=await supabase.from("tracked_shows").select("show:shows(tvmaze_id,title)").eq("user_id",user.id);
     if(dbError)throw dbError;
     const ids=(rows||[]).map((row:any)=>Number((Array.isArray(row.show)?row.show[0]:row.show)?.tvmaze_id)).filter(Boolean);
     const loaded=await Promise.all(ids.slice(0,35).map(async(id:number)=>{
      try{const r=await fetch("/api/lab/recommendation-show?id="+id);return r.ok?await r.json():null;}catch{return null;}
     }));
     const {data:excluded,error:excludedError}=await supabase.from("recommendation_dismissals").select("tvmaze_show_id,show_title").eq("user_id",user.id);
     if(active){setSignedIn(true);setAllTrackedIds(ids);setTracked(loaded.filter(Boolean));if(ids.length)setMode("tracked");if(!excludedError)setHidden((excluded||[]).map((x:any)=>({id:Number(x.tvmaze_show_id),name:x.show_title||"Unknown show"})));else setFeedback("Could not load saved hidden shows.");}
    }
   }catch{ /* Guests can still choose shows. */ }
   if(active){setAuthReady(true);setLoading(false);}
  }
  load();return()=>{active=false};
 },[refreshCycle]);
 useEffect(()=>{
  if(!signedIn||!authReady||syncLock.current)return;
  const pending=readGuest();if(!pending.picks.length)return;
  syncLock.current=true;setSyncing(true);setSyncError("");
  (async()=>{
   try{
    const db=getSupabase();const {data:{user},error:authError}=await db.auth.getUser();
    if(authError||!user)throw Error("Sign in again to sync your picks.");
    for(const show of pending.picks){
     const {data:{user:current}}=await db.auth.getUser();
     if(current?.id!==user.id)throw Error("Account changed; please try again.");
     const saved=await db.from("shows").upsert({tvmaze_id:show.id,title:show.name},{onConflict:"tvmaze_id"});
     if(saved.error)throw saved.error;
     const result=await db.from("shows").select("id").eq("tvmaze_id",show.id).single();
     if(result.error||!result.data)throw Error("Could not find saved show.");
     const link=await db.from("tracked_shows").upsert({user_id:user.id,show_id:result.data.id},{onConflict:"user_id,show_id",ignoreDuplicates:true});
     if(link.error)throw link.error;
     const latest=readGuest();const next={...latest,picks:latest.picks.filter(s=>s.id!==show.id)};
     writeGuest(next);setGuest(next);
     setAllTrackedIds(ids=>[...new Set([...ids,show.id])]);setTracked(prev=>prev.some(s=>s.id===show.id)?prev:[...prev,show]);
     window.dispatchEvent(new CustomEvent("mytvtracker:tracked-show-changed",{detail:{showId:show.id}}));
    }
    setSwipeNotice("Your saved picks are now in My Shows.");
    trackEvent("guest_swipe_import",{count:pending.picks.length});
   }catch{setSyncError("Some picks could not be synced. They are still saved on this device. Try again.");}
   finally{syncLock.current=false;setSyncing(false);}
  })();
 },[signedIn,authReady,retrySync]);
 useEffect(()=>{
  if(query.trim().length<2){setSearchResults([]);setSearching(false);return;}
  const controller=new AbortController();setSearching(true);
  const t=setTimeout(()=>{fetch("/api/lab/recommendation-search?q="+encodeURIComponent(query.trim()),{signal:controller.signal}).then(r=>r.ok?r.json():[]).then(d=>setSearchResults(d)).catch(()=>{}).finally(()=>setSearching(false));},300);
  return()=>{clearTimeout(t);controller.abort()};
 },[query]);
 const seeds=mode==="tracked"?tracked:selected.length?selected:guest.picks;
 const recommendations=useMemo(()=>{
  if(!seeds.length&&!home&&view!=="swipe")return [];
  const excluded=new Set([...allTrackedIds,...[...tracked,...selected,...hidden,...guest.picks].map(s=>s.id)]);
  return candidates.filter(s=>!excluded.has(s.id)&&s.language==="English"&&(s.genres||[]).length>0&&(yearFilter==="all"||(s.premiered&&Number(s.premiered.slice(0,4))>=Number(yearFilter))))
   .map(s=>({...s,...(seeds.length?rank(s,seeds):{score:(s.rating?.average||0)+(s.weight||0)*.02,reason:"Popular discovery pick"})})).filter(s=>home||view==="swipe"||!seeds.length||s.score>=5)
   .sort((a,b)=>((b.score+(refreshCycle%4)*((b.id%7)/20))-(a.score+(refreshCycle%4)*((a.id%7)/20)))).slice(0,showMore?36:12);
 },[candidates,seeds,selected,tracked,hidden,showMore,refreshCycle,yearFilter,allTrackedIds,guest.picks,home,view]);
 const current=recommendations[0];
 const guestLocked=authReady&&!signedIn&&guest.count>=GUEST_SWIPE_LIMIT;
 async function swipeDecision(show:Show,direction:"left"|"right"){
  if(swipeLock.current||!authReady||syncing)return;
  swipeLock.current=true;setSwipeBusy(true);setDrag(0);setSwipeNotice("");
  try{
   if(!signedIn){
    const previous=readGuest();
    if(previous.count>=GUEST_SWIPE_LIMIT){setGuest(previous);setShowPrompt(true);return;}
    const next={...previous,count:previous.count+1,picks:direction==="right"&&!previous.picks.some(s=>s.id===show.id)?[...previous.picks,show]:previous.picks};
    const trigger=next.count>=GUEST_SWIPE_LIMIT;
    if(trigger)next.prompted=true;
    if(direction==="left"){
     const updated=[...hidden.filter(x=>x.id!==show.id),{id:show.id,name:show.name}];
     localStorage.setItem("mytvtracker:recommendation-hidden",JSON.stringify(updated));setHidden(updated);setLastHidden({id:show.id,name:show.name});
    }
    writeGuest(next);setGuest(next);
    if(direction==="right")setSwipeNotice("Saved "+show.name+" on this device.");
    if(trigger)setShowPrompt(true);
    trackEvent("guest_swipe",{direction,swipe_count:next.count,saved_count:next.picks.length});
    if(trigger)trackEvent("guest_swipe_signup_prompt",{swipe_count:next.count,saved_count:next.picks.length});
    return;
   }
   if(direction==="left"){
    await dismiss(show);
   }else{
    if(!signedIn){setSwipeNotice("Sign in to track this show.");return;}
    const db=getSupabase();const {data:{user},error:authError}=await db.auth.getUser();
    if(authError||!user)throw Error("Sign in again to track shows.");
    const saved=await db.from("shows").upsert({tvmaze_id:show.id,title:show.name},{onConflict:"tvmaze_id"});
    if(saved.error)throw saved.error;
    const result=await db.from("shows").select("id").eq("tvmaze_id",show.id).single();
    if(result.error||!result.data)throw Error("Could not save show.");
    const link=await db.from("tracked_shows").upsert({user_id:user.id,show_id:result.data.id},{onConflict:"user_id,show_id"});
    if(link.error)throw link.error;
    setAllTrackedIds(ids=>[...new Set([...ids,show.id])]);
    setTracked(prev=>prev.some(s=>s.id===show.id)?prev:[...prev,show]);
    setSwipeNotice("Added "+show.name+" to My Shows.");
    window.dispatchEvent(new CustomEvent("mytvtracker:tracked-show-changed",{detail:{showId:show.id}}));
    try{trackEvent("track_show",{show_id:show.id,show_name:show.name});}catch{}
   }
  }catch(e){setSwipeNotice(e instanceof Error?e.message:"Could not save your choice. Please try again.");}
  finally{swipeLock.current=false;setSwipeBusy(false);}
 }
 const Controls=home?"details":"section";
 return <div className="recommendation-lab-layout">
  <Controls className="panel recommendation-controls" style={{padding:home?14:24}}>
   {home?<summary style={{cursor:"pointer",fontWeight:700}}>Personalize your recommendations (optional)</summary>:<h2 style={{marginTop:0}}>Find your next show</h2>}
   <div style={{display:"flex",flexWrap:"wrap",gap:10,marginBottom:18}}>
    {signedIn&&<button type="button" onClick={()=>{setMode("tracked");setShowMore(false)}} className="nav-pill" style={{border:mode==="tracked"?"2px solid #f59e0b":"1px solid #777",padding:"10px 16px",cursor:"pointer"}}>Based on Shows I’m Watching Now ({tracked.length})</button>}
    <button type="button" onClick={()=>{setMode("pick");setShowMore(false)}} className="nav-pill" style={{border:mode==="pick"?"2px solid #f59e0b":"1px solid #777",padding:"10px 16px",cursor:"pointer"}}>Based on Shows I Love(d)</button>
   </div>
   {mode==="pick"?<div>
    <p className="muted">{home?"Optional: pick a few favourites to personalize your deck.":"Pick 3–5 favourites — old or new."}</p>
    <input aria-label="Search favourite TV shows" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search a show, e.g. Breaking Bad" style={{width:"100%",maxWidth:520,padding:13,borderRadius:10,border:"1px solid #777",background:"var(--panel)",color:"inherit"}}/>
    {searching&&<p className="muted">Searching…</p>}
    {query.length>=2&&<div style={{display:"grid",gap:6,maxWidth:600,marginTop:10}}>{searchResults.filter(s=>!selected.some(x=>x.id===s.id)).slice(0,8).map(s=><button key={s.id} type="button" onClick={()=>{setSelected(a=>[...a,s]);setQuery("");setSearchResults([]);setShowMore(false)}} style={{display:"flex",gap:12,alignItems:"center",textAlign:"left",padding:9,border:"1px solid var(--line)",borderRadius:9,background:"var(--panel)",color:"inherit",cursor:"pointer"}}>{s.image?.medium&&<img src={s.image.medium} alt="" width={32} height={44} style={{objectFit:"cover",borderRadius:4}}/>}<span>{s.name} <span className="muted">· {(s.genres||[]).slice(0,2).join(", ")}</span></span><strong style={{marginLeft:"auto"}}>+ Add</strong></button>)}</div>}
    {selected.length>0&&<p className="muted" style={{fontSize:13,marginTop:12}}>Your picks won’t be added to My Shows.</p>}
    <div style={{display:"flex",flexWrap:"wrap",gap:8,marginTop:16}}>{selected.map(s=><button type="button" key={s.id} onClick={()=>setSelected(a=>a.filter(x=>x.id!==s.id))} style={{padding:"9px 12px",border:"1px solid #f59e0b",borderRadius:30,background:"var(--panel)",color:"inherit",cursor:"pointer"}}>{s.name} ×</button>)}</div>
   </div>:<p className="muted">Inspired by your tracked shows. <Link href="/my-shows" className="accent">Manage My Shows</Link></p>}
   {!home&&loading&&<TvBotLoader label="Tuning your recommendations…"/>}
   {!home&&error&&<p role="alert" className="muted">{error}</p>}
  </Controls>
  <section>
   <h2>{seeds.length?"Recommended for you":home?"Start swiping":view==="swipe"?"Discover shows":"Your recommendations will appear here"}</h2>
   {home&&loading&&<TvBotLoader label="Tuning your recommendations…"/>}{home&&error&&<p role="alert">{error}</p>}
   {syncing&&<p role="status">Saving your guest picks to My Shows…</p>}
   {syncError&&<p role="alert">{syncError} <button type="button" className="nav-pill" onClick={()=>setRetrySync(v=>v+1)}>Retry sync</button></p>}
   {authReady&&!signedIn&&(view==="swipe"||home)&&<div className="panel" style={{padding:16,marginBottom:14}}>
    <strong>{guest.picks.length} {guest.picks.length===1?"show":"shows"} saved · {Math.min(guest.count,GUEST_SWIPE_LIMIT)} / {GUEST_SWIPE_LIMIT} free swipes</strong>
    <p className="muted" style={{margin:"8px 0"}}>{guest.picks.length?"Saved on this device. Sign in anytime to keep your picks across devices.":"Start swiping — no account needed."}</p>
    {guest.picks.length>0&&<details style={{marginBottom:12}}><summary>View saved picks</summary><ul>{guest.picks.map(s=><li key={s.id}><Link href={"/show/"+s.id}>{s.name}</Link></li>)}</ul></details>}
    <div style={{display:"flex",gap:12,flexWrap:"wrap"}}>{guest.picks.length>0&&<Link className="accent" href="/login?mode=register&next=%2F%23swipe-discover" onClick={()=>trackEvent("guest_swipe_signup_click",{saved_count:guest.picks.length})}>Save to a free account</Link>}<Link className="accent" href="/login?next=%2F%23swipe-discover">Sign in</Link></div>
   </div>}
   {guestLocked&&(view==="swipe"||showPrompt)&&<div ref={promptRef} role="region" aria-label="Save your discoveries" className="panel" style={{padding:20,border:"2px solid var(--accent)",marginBottom:16}}>
    <h3 style={{marginTop:0}}>Ready to keep discovering?</h3><p>You've used your 25 free swipes{guest.picks.length?(" and saved "+guest.picks.length):""}. Create a free account or sign in to unlock unlimited swipes and keep your saved picks.</p>
    <div style={{display:"flex",gap:12,flexWrap:"wrap"}}><Link className="primary-button" href="/login?mode=register&next=%2F%23swipe-discover">Save my picks</Link><Link className="nav-pill" href="/login?next=%2F%23swipe-discover" style={{padding:10}}>Sign in</Link><button className="nav-pill" style={{padding:10}} type="button" onClick={()=>{setShowPrompt(false);setView("grid")}}>Browse shows instead</button></div>
   </div>}
   {lastHidden&&<p role="status" className="muted">Hidden <strong>{lastHidden.name}</strong>. <button type="button" onClick={()=>restore(lastHidden)} className="accent" style={{background:"none",border:0,cursor:"pointer",fontWeight:800}}>Undo</button></p>}
   {feedback&&<p role="alert" className="muted">{feedback}</p>}
   {hiddenLoaded&&hidden.length>0&&<div style={{marginBottom:18}}><button type="button" onClick={()=>setShowHidden(v=>!v)} className="nav-pill" style={{padding:"9px 13px",cursor:"pointer"}}>{showHidden?"Hide list":"Manage hidden shows"} ({hidden.length})</button>
    {showHidden&&<div className="panel" style={{marginTop:10,padding:15,display:"flex",gap:10,flexWrap:"wrap"}}>{hidden.map(s=><button type="button" key={s.id} onClick={()=>restore(s)} style={{padding:"9px 12px",border:"1px solid var(--line)",borderRadius:9,background:"var(--panel)",color:"inherit",cursor:"pointer"}}>{s.name} · Restore</button>)}</div>}</div>}
   {!seeds.length&&!home&&view!=="swipe"&&<p className="muted">{mode==="tracked"?"No tracked shows were found. Choose a few favourites instead.":"Choose shows you love or loved above to discover similar series — whether they are still airing or have ended."}</p>}
   {!!seeds.length&&!loading&&<p className="muted">Based on your shows.</p>}
   {(!!seeds.length||home||view==="swipe")&&!loading&&!recommendations.length&&<p className="muted">No close matches in our current discovery catalogue. Try choosing shows with different genres.</p>}
   <div style={{display:"flex",alignItems:"center",gap:10,flexWrap:"wrap",margin:"14px 0 20px"}}><label htmlFor="recommendation-year" className="muted">Originally premiered</label><select id="recommendation-year" value={yearFilter} onChange={e=>{setYearFilter(e.target.value);setShowMore(false)}} style={{padding:"10px 12px",borderRadius:9}}><option value="all">Any year</option><option value="2020">2020 or newer</option><option value="2023">2023 or newer</option><option value="2025">2025 or newer</option></select></div>
   <div role="group" aria-label="Recommendation view" style={{display:"flex",gap:8,flexWrap:"wrap",marginBottom:18}}>
    <button type="button" className="nav-pill" aria-pressed={view==="grid"} style={{padding:"10px 15px",border:view==="grid"?"2px solid var(--accent)":"1px solid var(--line)"}} disabled={swipeBusy} onClick={()=>setView("grid")}>Grid</button>
    <button type="button" className="nav-pill" aria-pressed={view==="swipe"} style={{padding:"10px 15px",border:view==="swipe"?"2px solid var(--accent)":"1px solid var(--line)"}} disabled={swipeBusy} onClick={()=>setView("swipe")}>Swipe to Discover</button>
   </div>
   {view==="swipe"&&<section aria-label="Swipe to Discover" style={{maxWidth:440,margin:"0 auto 24px"}}>
    <p className="muted" style={{textAlign:"center"}}>{guestLocked?"Sign in to unlock unlimited swipes.":`Swipe left to pass or right to ${signedIn?"track":"save"}. You can also use the buttons below.`}</p>
    {swipeNotice&&<p role="status" style={{textAlign:"center"}}>{swipeNotice} {swipeNotice==="Sign in to track this show."&&<Link className="accent" href="/login?next=%2Fdiscover">Sign in</Link>}</p>}
    {current&&!loading&&authReady&&!guestLocked&&<article key={current.id} className="panel" style={{padding:12,overflow:"hidden",opacity:swipeBusy ? 0.75 : 1}}>
     <div style={{position:"relative",touchAction:"pan-y",userSelect:"none",transform:"translateX("+drag+"px) rotate("+drag/22+"deg)",transition:gesture.current?"none":"transform 160ms ease",cursor:"grab"}}
      onPointerDown={e=>{if(swipeBusy||!e.isPrimary||e.button!==0)return;gesture.current={x:e.clientX,y:e.clientY,id:e.pointerId};e.currentTarget.setPointerCapture(e.pointerId);}}
      onPointerMove={e=>{const g=gesture.current;if(!g||g.id!==e.pointerId)return;const dx=e.clientX-g.x,dy=e.clientY-g.y;if(Math.abs(dx)>Math.abs(dy))setDrag(Math.max(-120,Math.min(120,dx)));}}
      onPointerCancel={()=>{gesture.current=null;setDrag(0)}}
      onLostPointerCapture={()=>{gesture.current=null;setDrag(0)}}
      onPointerUp={e=>{const g=gesture.current;gesture.current=null;setDrag(0);if(!g||g.id!==e.pointerId)return;const dx=e.clientX-g.x,dy=e.clientY-g.y;if(Math.abs(dx)>65&&Math.abs(dx)>Math.abs(dy)*1.4)void swipeDecision(current,dx>0?"right":"left");}}>
      {current.image?.original||current.image?.medium?<img draggable={false} src={current.image.original||current.image.medium} alt={current.name+" poster"} style={{width:"100%",height:"min(45vh, 360px)",objectFit:"contain",borderRadius:10,background:"#131722",display:"block"}}/>:<div style={{height:220,display:"grid",placeItems:"center",background:"#1b2635",borderRadius:10}}>No poster</div>}
      {Math.abs(drag)>28&&<strong aria-hidden="true" style={{position:"absolute",top:18,left:18,padding:"8px 12px",borderRadius:8,background:drag>0?"#166534":"#991b1b",color:"white"}}>{drag>0?(signedIn?"TRACK":"SAVE"):"PASS"}</strong>}
      <h3 style={{margin:"14px 0 5px",fontSize:23}}>{current.name}</h3>
      <p className="muted" style={{margin:"0 0 10px",fontSize:13}}>{[current.premiered?.slice(0,4),current.network?.name||current.webChannel?.name,...(current.genres||[]).slice(0,2)].filter(Boolean).join(" · ")}</p>
      <p className="accent" style={{fontSize:13,fontWeight:700}}>{seeds.length&&current.score>=5?"Because you like "+current.reason:"Discovery pick"}</p>
      <p className="muted" style={{fontSize:14,lineHeight:1.5}}>{clean(current.summary).slice(0,260)}{clean(current.summary).length>260?"…":""}</p>
     </div>
     <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginTop:12}}>
      <button className="nav-pill" type="button" disabled={swipeBusy} onClick={()=>void swipeDecision(current,"left")} style={{padding:14,border:"1px solid #e57373",fontWeight:800}}>✕ Pass</button>
      <button className="nav-pill" type="button" disabled={swipeBusy} onClick={()=>void swipeDecision(current,"right")} style={{padding:14,border:"1px solid #65cc92",fontWeight:800}}>{swipeBusy?"Saving…":signedIn?"+ Track show":"+ Save show"}</button>
     </div>
     <div style={{display:"flex",gap:12,justifyContent:"center",flexWrap:"wrap",margin:"14px 0 4px"}}><Link className="accent" href={"/show/"+current.id}>Show details</Link><a className="accent" href={"https://www.youtube.com/results?search_query="+encodeURIComponent(current.name+" official trailer")} target="_blank" rel="noopener noreferrer">Find trailer</a></div>
    </article>}
   </section>}
   {view==="grid"&&<div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(190px,1fr))",gap:16}}>
    {recommendations.map(s=><article key={s.id} className="panel" style={{padding:12,display:"flex",flexDirection:"column",gap:9}}>
     <Link href={"/show/"+s.id} style={{textDecoration:"none",color:"inherit"}}>{s.image?.medium?<img src={s.image.original||s.image.medium} alt={s.name+" poster"} loading="lazy" style={{width:"100%",aspectRatio:"2/3",objectFit:"cover",borderRadius:10}}/>:<div style={{aspectRatio:"2/3",display:"grid",placeItems:"center",background:"#1b2635",borderRadius:10}}>No poster</div>}<h3 style={{margin:"10px 0 0",fontSize:17}}>{s.name}</h3><span className="muted" style={{display:"block",fontSize:13,marginTop:4}}>First aired: {s.premiered?.slice(0,4)||"Year unknown"}</span></Link>
     <div style={{fontSize:12,color:"#f59e0b",fontWeight:700}}>{seeds.length&&s.score>=5?"Because you like "+s.reason:"Discovery pick"}</div>
     <p className="muted" style={{fontSize:13,lineHeight:1.5,margin:0,flex:1}}>{clean(s.summary).slice(0,145)}{clean(s.summary).length>145?"…":""}</p>
     <div style={{fontSize:12}}>{(s.genres||[]).slice(0,3).join(" · ")}</div>
     <div className="recommendation-card-actions"><TrackButton showId={s.id} title={s.name} compact/><a className="nav-pill recommendation-trailer-link" href={"https://www.youtube.com/results?search_query="+encodeURIComponent(s.name+" official trailer")} target="_blank" rel="noopener noreferrer" aria-label={"Find trailer for "+s.name}>▶ Find Trailer</a></div><button type="button" onClick={()=>dismiss(s)} aria-label={"Not interested in "+s.name} style={{padding:"9px 12px",border:"1px solid var(--line)",borderRadius:9,background:"transparent",color:"inherit",cursor:"pointer",fontWeight:700}}>✕ Not interested</button>
    </article>)}
   </div>}
   {view==="grid"&&recommendations.length>=12&&!showMore&&<button type="button" onClick={()=>setShowMore(true)} className="nav-pill" style={{marginTop:20,padding:12,cursor:"pointer"}}>Show more recommendations</button>}
  </section>
 </div>;
}
