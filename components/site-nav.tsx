"use client";

import Link from "next/link";
import TvBotMark from "@/components/tv-bot-mark";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { getSupabase } from "@/lib/supabase";

const links = [
  { href: "/today", label: "Today" },
  { href: "/my-shows", label: "My Shows" },
  { href: "/upcoming", label: "Upcoming" },
  { href: "/discover", label: "Discover" },
  { href: "/settings/notifications", label: "Notifications" },
  { href: "/profile", label: "Profile" },
];

export default function SiteNav() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [authenticated, setAuthenticated] = useState<boolean | null>(null);
  useEffect(() => {
    const supabase = getSupabase();
    supabase.auth.getUser().then(({data})=>setAuthenticated(!!data.user)).catch(()=>setAuthenticated(false));
    const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,session)=>setAuthenticated(!!session?.user));
    return ()=>subscription.unsubscribe();
  }, []);
  const gated = (href:string)=>["/my-shows","/settings/notifications","/profile"].includes(href);
  const navHref = (href:string)=>authenticated===false&&gated(href)?"/login?next="+encodeURIComponent(href):href;

  useEffect(() => {
    if (!open) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };

    document.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  const isActive = (href: string) =>
    href === "/settings/notifications"
      ? pathname.startsWith("/settings")
      : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <nav className="site-nav">
      <Link href="/" className="site-brand" style={{display:"inline-flex",alignItems:"center",gap:9}} onClick={() => setOpen(false)}>
        <TvBotMark size={31}/><span><span className="accent">MY TV</span> TRACKER</span>
      </Link>

      <div className="site-nav-links">
        {links.map((link) => (
          <Link
            key={link.href}
            className={`nav-pill${isActive(link.href) ? " active" : ""}`}
            href={navHref(link.href)}
            title={authenticated===false&&gated(link.href)?"Sign in to use "+link.label:undefined}
            style={authenticated===false&&gated(link.href)?{opacity:.56}:undefined}
          >
            {link.label}
          </Link>
        ))}
        {authenticated===false&&<Link href="/login" className="nav-pill" style={{border:"1px solid var(--accent)",color:"var(--accent)"}}>Sign in / Join</Link>}
      </div>

      <button
        type="button"
        className={`mobile-menu-button${open ? " open" : ""}`}
        aria-label={open ? "Close menu" : "Open menu"}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <span />
        <span />
        <span />
      </button>

      {open && (
        <div className="mobile-nav-backdrop" onClick={() => setOpen(false)}>
          <div
            className="mobile-nav-drawer"
            role="dialog"
            aria-label="Navigation menu"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mobile-nav-header">
              <span className="eyebrow">MENU</span>
              <button
                type="button"
                className="mobile-nav-close"
                aria-label="Close menu"
                onClick={() => setOpen(false)}
              >
                ×
              </button>
            </div>
            <div className="mobile-nav-list">
              {[...links.slice(0, 4), { href: "/blog", label: "Blog" }, ...links.slice(4)].map((link) => (
                <Link
                  key={link.href}
                  className={`mobile-nav-link${isActive(link.href) ? " active" : ""}`}
                  href={navHref(link.href)}
                  style={authenticated===false&&gated(link.href)?{opacity:.6}:undefined}
                  onClick={() => setOpen(false)}
                >
                  <span>{link.label}{authenticated===false&&gated(link.href)?" · Sign in required":""}</span>
                  <span className="mobile-nav-arrow">›</span>
                </Link>
              ))}
              {authenticated===false&&<Link href="/login" className="mobile-nav-link" onClick={()=>setOpen(false)}>Sign in / Create account</Link>}
            </div>
          </div>
        </div>
      )}
    </nav>
  );
}
