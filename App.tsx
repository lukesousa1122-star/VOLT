import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity, ArrowUpRight, Boxes, Check, ChevronRight, CircleHelp,
  Download, ExternalLink, LayoutDashboard, LogOut, Menu, MessageSquare,
  Plus, RefreshCw, Shield, ShoppingBag, Users, X, Zap
} from "lucide-react";
import { supabase, ROLE_LABELS, type VoltRole } from "./lib/supabase";
import type { Session } from "@supabase/supabase-js";
import OwnerBotSettings from "./components/OwnerBotSettings";

type Tab = "Overview" | "Build Library" | "Shop Manager" | "Community" | "Staff & Roles" | "Settings";
type Build = { id: string; name: string; version: string; platform: string; description: string; download_url: string; published: boolean; checksum_sha256: string | null };
type CatalogItem = { id: string; name: string; description: string; category: string; image_url: string | null; active: boolean };
type StaffRow = { user_id: string; role: VoltRole; profiles?: { display_name: string | null; username: string | null } | null };
const navigation: { name: Tab; icon: typeof LayoutDashboard }[] = [
  { name: "Overview", icon: LayoutDashboard }, { name: "Build Library", icon: Boxes },
  { name: "Shop Manager", icon: ShoppingBag }, { name: "Community", icon: MessageSquare },
  { name: "Staff & Roles", icon: Users }, { name: "Settings", icon: Shield }
];
const descriptions: Record<Tab, string> = {
  Overview: "Your operational view across the VOLT ecosystem.",
  "Build Library": "Publish and manage builds you are authorized to distribute.",
  "Shop Manager": "Manage VOLT's independent catalog and featured rotations.",
  Community: "Connect community operations and Discord workflows.",
  "Staff & Roles": "Review access. Privileged changes are enforced by trusted server code.",
  Settings: "Authentication, account details, and platform configuration."
};

export default function App() {
  const [tab, setTab] = useState<Tab>("Overview");
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<VoltRole | null>(null);
  const [loading, setLoading] = useState(true);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [notice, setNotice] = useState("");
  const [builds, setBuilds] = useState<Build[]>([]);
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [staff, setStaff] = useState<StaffRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [buildForm, setBuildForm] = useState({ name: "", version: "", platform: "Windows", description: "", download_url: "", checksum_sha256: "" });
  const [itemForm, setItemForm] = useState({ name: "", description: "", category: "featured", image_url: "" });
  const isOwner = role === "OWNER";
  const isStaff = Boolean(role);

  const refreshIdentity = useCallback(async (current: Session | null) => {
    setSession(current);
    if (!current || !supabase) { setRole(null); setLoading(false); return; }
    const { data } = await supabase.from("user_roles").select("role").eq("user_id", current.user.id).maybeSingle();
    setRole((data?.role as VoltRole | undefined) ?? null);
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!supabase) { setLoading(false); return; }
    supabase.auth.getSession().then(({ data }) => refreshIdentity(data.session));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => {
      queueMicrotask(() => refreshIdentity(next));
    });
    return () => listener.subscription.unsubscribe();
  }, [refreshIdentity]);

  const loadData = useCallback(async () => {
    if (!supabase) return;
    const [b, c, s] = await Promise.all([
      supabase.from("builds").select("*").order("created_at", { ascending: false }),
      supabase.from("catalog_items").select("*").order("sort_order", { ascending: true }),
      isStaff ? supabase.from("user_roles").select("user_id,role,profiles(display_name,username)").order("created_at", { ascending: true }) : Promise.resolve({ data: [] as StaffRow[] })
    ]);
    if (b.error) setNotice(b.error.message); else setBuilds((b.data ?? []) as Build[]);
    if (c.error) setNotice(c.error.message); else setItems((c.data ?? []) as CatalogItem[]);
    if (!s.error) setStaff((s.data ?? []) as unknown as StaffRow[]);
  }, [isStaff]);

  useEffect(() => { if (session) void loadData(); }, [session, loadData]);

  async function signIn(provider: "discord" | "google") {
    if (!supabase) { setNotice("Configure the Supabase URL and anon key in .env.local first."); return; }
    const { error } = await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo: window.location.origin, scopes: provider === "discord" ? "identify email" : undefined }
    });
    if (error) setNotice(error.message);
  }

  async function signOut() {
    await supabase?.auth.signOut();
    setRole(null);
    setSession(null);
  }

  async function addBuild(event: React.FormEvent) {
    event.preventDefault();
    if (!supabase || !session) return;
    setBusy(true);
    const { error } = await supabase.from("builds").insert({ ...buildForm, created_by: session.user.id, published: false });
    setBusy(false);
    if (error) setNotice(error.message);
    else { setBuildForm({ name: "", version: "", platform: "Windows", description: "", download_url: "", checksum_sha256: "" }); setNotice("Build saved as unpublished."); await loadData(); }
  }

  async function publishBuild(build: Build) {
    if (!supabase) return;
    const { error } = await supabase.from("builds").update({ published: !build.published }).eq("id", build.id);
    setNotice(error?.message ?? (build.published ? "Build unpublished." : "Build published."));
    await loadData();
  }

  async function addCatalogItem(event: React.FormEvent) {
    event.preventDefault();
    if (!supabase || !session) return;
    setBusy(true);
    const { error } = await supabase.from("catalog_items").insert({ ...itemForm, created_by: session.user.id, active: true });
    setBusy(false);
    if (error) setNotice(error.message);
    else { setItemForm({ name: "", description: "", category: "featured", image_url: "" }); setNotice("Catalog item added."); await loadData(); }
  }

  async function toggleItem(item: CatalogItem) {
    const { error } = await supabase!.from("catalog_items").update({ active: !item.active }).eq("id", item.id);
    setNotice(error?.message ?? "Catalog status updated."); await loadData();
  }

  async function ownerRoleAction(userId: string, nextRole: VoltRole | "REVOKE") {
    if (!supabase) return;
    const { data: { session: current } } = await supabase.auth.getSession();
    if (!current) return;
    const { data, error } = await supabase.functions.invoke("owner-admin", {
      body: { action: nextRole === "REVOKE" ? "revoke_role" : "grant_role", userId, role: nextRole === "REVOKE" ? null : nextRole },
      headers: { Authorization: `Bearer ${current.access_token}` }
    });
    setNotice(error?.message ?? data?.message ?? "Role operation completed.");
    await loadData();
  }

  const metrics = useMemo(() => [
    { label: "Total builds", value: String(builds.length), note: `${builds.filter(x => x.published).length} published`, icon: Boxes },
    { label: "Catalog items", value: String(items.length), note: `${items.filter(x => x.active).length} active`, icon: ShoppingBag },
    { label: "Access level", value: role ? ROLE_LABELS[role] : "Member", note: role ? "Staff access enabled" : "Standard account", icon: Shield },
    { label: "Backend", value: supabase ? "Connected" : "Setup needed", note: "Supabase connection status", icon: Activity }
  ], [builds, items, role]);

  if (loading) return <div className="loading-screen"><div className="volt-mark">ϟ</div><p>Initializing VOLT control center…</p></div>;

  return <div className="shell">
    <aside className={`sidebar ${mobileMenu ? "open" : ""}`}>
      <div className="brand"><b><span>ϟ</span> VOLT</b><small>CONTROL CENTER</small></div>
      <div className="workspace"><b>VOLT Network</b><small>Independent platform</small></div>
      <label className="nav-label">WORKSPACE</label>
      <nav>{navigation.map(({ name, icon: Icon }) => <button key={name} className={tab === name ? "active" : ""} onClick={() => { setTab(name); setMobileMenu(false); }}><Icon size={17}/>{name}<ChevronRight className="nav-chevron" size={14}/></button>)}</nav>
      <div className="sidefoot"><span>● CONTROL CENTER</span><p>{session ? (session.user.email ?? session.user.id) : "Not signed in"}</p><small>{role ? ROLE_LABELS[role] : "Community member"}</small></div>
    </aside>
    <main>
      <header><button className="hamb" onClick={() => setMobileMenu(!mobileMenu)}><Menu/></button><span>VOLT <i>/</i> {tab}</span><div className="header-right">{session ? <><small>{role ? ROLE_LABELS[role] : "MEMBER"}</small><button className="icon-button" title="Sign out" onClick={signOut}><LogOut size={17}/></button></> : <small>GUEST SESSION</small>}</div></header>
      <section className="content">
        <div className="heading"><div><label>VOLT NETWORK / CONTROL CENTER</label><h1>{tab === "Overview" ? "Welcome to VOLT." : tab}</h1><p>{descriptions[tab]}</p></div><button className="action secondary" onClick={() => void loadData()}><RefreshCw size={15}/> Refresh</button></div>
        {!session && <section className="signin-card"><div className="signin-symbol"><Shield/></div><div><h2>Sign in to your workspace</h2><p>Use your linked Discord account to access your VOLT profile and permitted tools.</p></div><div className="signin-actions"><button className="action" onClick={() => void signIn("discord")}>Continue with Discord <ArrowUpRight size={15}/></button><button className="text-button" onClick={() => void signIn("google")}>Use Google instead</button></div></section>}
        {tab === "Overview" && <><div className="hero"><label>● VOLT PLATFORM</label><h2>One network.<br/><em>Full control.</em></h2><p>Manage your authorized builds, independent catalog, and community operations from one place.</p><button className="action" onClick={() => setTab("Build Library")}>Open build library <ArrowUpRight size={15}/></button><div className="heroV">V</div></div><div className="section"><div><h3>Workspace overview</h3><p>Metrics are loaded from your connected database.</p></div><small>LIVE DATABASE</small></div><div className="stats">{metrics.map(({label,value,note,icon:Icon}) => <article key={label}><small>{label}</small><Icon size={17}/><strong>{value}</strong><p>{note}</p></article>)}</div><div className="grid"><article><h3>Quick access</h3><div className="quick">{navigation.slice(1).map(({name,icon:Icon})=><button key={name} onClick={()=>setTab(name)}><Icon size={18}/><span><b>{name}</b><small>{descriptions[name]}</small></span><ArrowUpRight size={15}/></button>)}</div></article><article><h3>Recent builds</h3>{builds.slice(0,4).length ? builds.slice(0,4).map(b=><div className="activity-row" key={b.id}><Boxes size={16}/><span><b>{b.name}</b><small>{b.version} · {b.published ? "Published" : "Draft"}</small></span></div>) : <div className="empty"><Activity/><b>No builds yet</b><p>Add your first authorized build in Build Library.</p></div>}</article></div></>}
        {tab === "Build Library" && <><div className="module-intro"><h2>Build library</h2><p>Only distribute software and files you have permission to share. Download links should use trusted HTTPS storage.</p></div>{isStaff ? <form className="form-card" onSubmit={addBuild}><h3><Plus size={17}/> Add a build</h3><div className="form-grid"><input required placeholder="Build name" value={buildForm.name} onChange={e=>setBuildForm({...buildForm,name:e.target.value})}/><input required placeholder="Version" value={buildForm.version} onChange={e=>setBuildForm({...buildForm,version:e.target.value})}/><input placeholder="Platform (Windows, iOS…)" value={buildForm.platform} onChange={e=>setBuildForm({...buildForm,platform:e.target.value})}/><input required type="url" placeholder="Authorized HTTPS download URL" value={buildForm.download_url} onChange={e=>setBuildForm({...buildForm,download_url:e.target.value})}/><input placeholder="SHA-256 checksum (optional)" value={buildForm.checksum_sha256} onChange={e=>setBuildForm({...buildForm,checksum_sha256:e.target.value})}/><textarea placeholder="Description" value={buildForm.description} onChange={e=>setBuildForm({...buildForm,description:e.target.value})}/></div><button className="action" disabled={busy}>{busy ? "Saving…" : "Save build draft"}</button></form> : <div className="notice"><Shield size={17}/> Staff access is required to add or publish builds.</div>}<div className="list-card">{builds.length ? builds.map(b=><div className="data-row" key={b.id}><div className="data-icon"><Boxes/></div><div className="data-main"><b>{b.name} <small>{b.version}</small></b><p>{b.platform} · {b.description || "No description"}</p><span className={b.published ? "status good" : "status"}>{b.published ? "PUBLISHED" : "DRAFT"}</span></div><div className="row-actions">{b.published && <a className="icon-button" href={b.download_url} target="_blank" rel="noreferrer" title="Open download"><Download size={16}/></a>}{isStaff && <button className="text-button" onClick={()=>void publishBuild(b)}>{b.published ? "Unpublish" : "Publish"}</button>}</div></div>) : <div className="empty"><Boxes/><b>No builds available</b><p>Authorized published builds will appear here.</p></div>}</div></>}
        {tab === "Shop Manager" && <><div className="module-intro"><h2>Independent catalog</h2><p>This catalog is VOLT-managed and does not change any third-party game's live storefront.</p></div>{isStaff && <form className="form-card" onSubmit={addCatalogItem}><h3><Plus size={17}/> Add catalog item</h3><div className="form-grid"><input required placeholder="Item name" value={itemForm.name} onChange={e=>setItemForm({...itemForm,name:e.target.value})}/><input placeholder="Category" value={itemForm.category} onChange={e=>setItemForm({...itemForm,category:e.target.value})}/><input type="url" placeholder="Image URL (optional)" value={itemForm.image_url} onChange={e=>setItemForm({...itemForm,image_url:e.target.value})}/><textarea placeholder="Description" value={itemForm.description} onChange={e=>setItemForm({...itemForm,description:e.target.value})}/></div><button className="action" disabled={busy}>{busy ? "Saving…" : "Add catalog item"}</button></form>}<div className="catalog-grid">{items.map(item=><article className="catalog-card" key={item.id}>{item.image_url ? <img src={item.image_url} alt="" /> : <div className="catalog-placeholder"><ShoppingBag/></div>}<div><small>{item.category}</small><h3>{item.name}</h3><p>{item.description}</p>{isStaff && <button className="text-button" onClick={()=>void toggleItem(item)}>{item.active ? "Deactivate" : "Activate"}</button>}</div></article>)}</div>{!items.length && <div className="empty"><ShoppingBag/><b>Catalog is empty</b><p>Items you add will appear here.</p></div>}</>}
        {tab === "Community" && <div className="module-panel"><MessageSquare size={25}/><h2>Discord community integration</h2><p>Discord sign-in is handled by Supabase OAuth. The separate bot service handles community commands and moderation workflows.</p><div className="notice"><CircleHelp size={17}/> Add the bot to your server only after setting its server-side token and required permissions. Never paste the bot token into this website.</div><a className="external-link" href="https://discord.com/developers/applications" target="_blank" rel="noreferrer">Discord Developer Portal <ExternalLink size={14}/></a></div>}
        {tab === "Staff & Roles" && <><div className="module-intro"><h2>Staff access</h2><p>Only the configured owner can grant or revoke roles. Role mutations are processed by a Supabase Edge Function.</p></div>{!isOwner && <div className="notice"><Shield size={17}/> Owner-only controls. Your current access: {role ? ROLE_LABELS[role] : "Member"}.</div>}<div className="list-card">{staff.map(person=><div className="data-row" key={person.user_id}><div className="data-icon"><Users/></div><div className="data-main"><b>{person.profiles?.display_name || person.profiles?.username || "VOLT user"}</b><p>{person.user_id}</p><span className="status">{ROLE_LABELS[person.role]}</span></div>{isOwner && person.role !== "OWNER" && <div className="row-actions"><select aria-label="Change role" defaultValue={person.role} onChange={e=>void ownerRoleAction(person.user_id,e.target.value as VoltRole)}>{Object.entries(ROLE_LABELS).filter(([r])=>r!=="OWNER").map(([r,label])=><option key={r} value={r}>{label}</option>)}</select><button className="text-button danger" onClick={()=>void ownerRoleAction(person.user_id,"REVOKE")}>Revoke</button></div>}</div>)}{!staff.length && <div className="empty"><Users/><b>No staff records loaded</b><p>Owner provisioning is a one-time secure server-side operation.</p></div>}</div></>}
        {tab === "Settings" && <div className="module-panel"><Shield size={25}/><h2>Account & security</h2><p>{session ? `Signed in as ${session.user.email ?? session.user.id}` : "You are browsing as a guest."}</p><div className="setting-row"><span>Authentication provider</span><b>{session?.app_metadata.provider ?? "Not connected"}</b></div><div className="setting-row"><span>VOLT role</span><b>{role ? ROLE_LABELS[role] : "MEMBER"}</b></div><div className="setting-row"><span>Supabase client</span><b>{supabase ? "Configured" : "Missing environment variables"}</b></div>{session && <button className="action secondary" onClick={signOut}><LogOut size={15}/> Sign out</button>}{isOwner && <OwnerBotSettings />}</div>}
        {notice && <button className="toast" onClick={()=>setNotice("")}>{notice}<X size={15}/></button>}
        <footer>VOLT CONTROL CENTER · v0.2.0 <span>Independent platform · Secure-by-default foundation</span></footer>
      </section>
    </main>
  </div>;
}
