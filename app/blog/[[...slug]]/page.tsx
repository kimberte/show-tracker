import type {Metadata} from "next";
import Link from "next/link";
import {notFound} from "next/navigation";
import SiteNav from "@/components/site-nav";
const slug="frisco-king-release-date-cast-episode-schedule", path="/blog/"+slug, title="Frisco King: Everything You Need to Know About the Tulsa King Spin-Off", description="The Paramount+ release date, episode schedule, cast and Tulsa King connections for Samuel L. Jackson’s Frisco King.";
const dates=["December 18, 2026","December 18, 2026","December 25, 2026","January 1, 2027","January 8, 2027","January 15, 2027","January 22, 2027","January 29, 2027"];
type Props={params:Promise<{slug?:string[]}>};
export function generateStaticParams(){return [{slug:[]},{slug:[slug]}]}
export async function generateMetadata({params}:Props):Promise<Metadata>{
 return (await params).slug?.length?{title:"Frisco King: Release Date, Cast & Episode Schedule",description,alternates:{canonical:path},openGraph:{type:"article",title,description,url:path}}:{title:"TV News & Watchlists",description:"TV news and premiere guides from My TV Tracker.",alternates:{canonical:"/blog"}};
}
function Cover(){
 return <svg viewBox="0 0 800 340" role="img" aria-label="Original illustration of a Texas street at dusk" style={{display:"block",width:"100%",height:"auto",borderRadius:14}}>
 <defs><linearGradient id="frisco-sky" x2="0" y2="1"><stop stopColor="#1f294b"/><stop offset="1" stopColor="#c2694f"/></linearGradient><linearGradient id="frisco-road" x2="0" y2="1"><stop stopColor="#363448"/><stop offset="1" stopColor="#171d2c"/></linearGradient></defs>
 <path fill="url(#frisco-sky)" d="M0 0h800v340H0z"/><circle cx="576" cy="145" r="72" fill="#ffbd73" opacity=".86"/>
 <path fill="#332b45" d="M0 213 87 142l77 54 58-36 71 44 84-51 79 55 66-36 82 28 76-56 120 62v134H0z"/>
 <path fill="url(#frisco-road)" d="m344 211 122 0 161 129H168z"/>
 <path d="m403 225-4 14m-5 14-5 20m-7 20-8 31" fill="none" stroke="#ffd284" strokeWidth="4" strokeLinecap="round" opacity=".8"/>
 <path fill="#161c2a" d="M0 155h139v27h72v-15h97v93H0zm800 30h-114v-14h-95v19h-83v62h292z"/>
 <path stroke="#e8a064" strokeWidth="5" d="M42 202h26m16 0h27m64 14h25m35-10h20m279 16h26m55-18h26m71 16h29" opacity=".8"/>
 <path d="M321 251v-77q0-11 10-11h14m145 88v-77q0-11-10-11h-14" fill="none" stroke="#1a2030" strokeWidth="4"/><path d="M340 164h9m121 0h-9" stroke="#ffd284" strokeWidth="5" strokeLinecap="round"/>
 </svg>;
}
export default async function Page({params}:Props){
 const parts=(await params).slug||[];if(parts.length&&(parts.length!==1||parts[0]!==slug))notFound();
 return <><SiteNav/><main style={{width:"min(calc(100% - 2rem), 46rem)",margin:"2rem auto 3rem",lineHeight:1.6}}>
 {!parts.length?<><h1>TV News &amp; Watchlists</h1><section className="panel" style={{padding:"1.25rem"}}><Cover/><p>December 15, 2026 · TV News</p><h2><Link href={path}>{title}</Link></h2><p>{description}</p><Link href={path}>Read the premiere guide →</Link></section></>:<article>
 <nav aria-label="Breadcrumb"><Link href="/blog">TV News &amp; Watchlists</Link></nav>
 <header style={{margin:"1rem 0"}}><p style={{fontWeight:700,color:"var(--accent)"}}>SERIES PREMIERE · DEC 18</p><h1 style={{fontSize:"clamp(1.9rem,6vw,3.1rem)",lineHeight:1.1,overflowWrap:"anywhere"}}>{title}</h1><p className="muted">My TV Tracker Editorial · <time dateTime="2026-12-15">December 15, 2026</time></p></header>
 <figure style={{margin:"1.25rem 0"}}><Cover/><figcaption className="muted" style={{fontSize:".82rem"}}>Original My TV Tracker illustration.</figcaption></figure>
 <p><strong>Frisco King premieres Friday, December 18 on Paramount+.</strong> Two episodes drop at launch, followed by one every Friday. Samuel L. Jackson reprises Russell Lee Washington Jr., the New Orleans gangster introduced in <em>Tulsa King</em> who heads to an affluent Texas suburb to start over.</p>
 <p><Link href="/show/85216">Open Frisco King’s episode guide and tracking →</Link></p>
 <section aria-labelledby="trailer"><h2 id="trailer">Official trailer</h2><figure style={{margin:"0 0 1.25rem"}}>
 <iframe title="Frisco King official trailer from Paramount+" src="https://www.youtube-nocookie.com/embed/wAFHBHXUzWE?rel=0" loading="lazy" referrerPolicy="strict-origin-when-cross-origin" allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen style={{display:"block",width:"100%",aspectRatio:"16 / 9",border:0,borderRadius:12,background:"#101723"}}/>
 <figcaption className="muted" style={{fontSize:".82rem",marginTop:".4rem"}}>Paramount+ · <a href="https://www.youtube.com/watch?v=wAFHBHXUzWE">Watch on YouTube</a></figcaption></figure></section>
 <section aria-labelledby="schedule"><h2 id="schedule">Season 1 release schedule</h2>
 <div style={{overflowX:"auto"}}><table style={{width:"100%",textAlign:"left",borderCollapse:"collapse"}}><thead><tr><th scope="col" style={{padding:".5rem"}}>Episode</th><th scope="col" style={{padding:".5rem"}}>Release date</th></tr></thead><tbody>{dates.map((date,n)=><tr key={n}><td style={{padding:".5rem",borderTop:"1px solid var(--line)"}}>Episode {n+1}{n===7?" · Finale":""}</td><td style={{padding:".5rem",borderTop:"1px solid var(--line)"}}>{date}</td></tr>)}</tbody></table></div></section>
 <section aria-labelledby="cast"><h2 id="cast">Cast and the <em>Tulsa King</em> connection</h2><p>Jackson leads a new cast that includes Asa Germann as Teddy, Kai Caster as Keith, Lilah Pate as London and Savanna Gann as Avery. Sylvester Stallone makes a special appearance as Dwight Manfredi. Taylor Sheridan wrote all eight episodes.</p><p>You can start with the spin-off. To see how Lee and Dwight know each other, catch Lee’s introduction in <em>Tulsa King</em> Season 3, Episodes 9 and 10. The Season 4 finale airs the same day <em>Frisco King</em> premieres.</p></section>
 <p><Link href="/show/85216">Find Frisco King on My TV Tracker →</Link></p><p className="muted">Sources: <a href="https://www.paramountplus.com/sneak-peak/frisco-king-taylor-sheridan-samuel-l-jackson/">Paramount+</a> and <a href="https://www.tvmaze.com/shows/85216/frisco-king/episodeguide">TVmaze</a>. Release dates may change.</p>
 </article>}</main></>;
}
