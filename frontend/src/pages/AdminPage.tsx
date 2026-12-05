import { useEffect, useState } from 'react';
import { Check, Loader2, LogOut, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { buildProject, journeyKey, mergeJourney, mergeProjects, readRemote, writeRemote } from '../services/contentService';
import type { DynamicContent, JourneyEntry, Milestone } from '../services/contentService';
import type { ProjectItem } from '../types/portfolio';

const KEY = 'portal_gh_token';
const card = 'rounded-[28px] border border-[var(--line)] bg-[var(--card,var(--bg-2))] p-6 shadow-[0_1px_2px_rgba(0,0,0,.04),0_20px_40px_-28px_rgba(0,0,0,.18)] sm:p-8';
const noProj = { github: '', live: '', title: '', tagline: '', summary: '', category: '' };
const noJour = { period: '', role: '', organization: '', location: '', description: '' };
const JTYPES = ['internship', 'hackathon', 'academic', 'industry'];

const toLines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean);
const toList = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean);
const webUrl = (u: string) => { const t = u.trim(); return !t ? '' : /^https?:\/\//i.test(t) ? t : `https://${t}`; };

const Field: React.FC<{ label: string; value: string; onChange: (v: string) => void; area?: boolean; rows?: number; type?: string; placeholder?: string }> = ({ label, value, onChange, area, rows, type, placeholder }) => (
    <label className="block">
        <span className="mb-1.5 block text-sm font-medium">{label}</span>
        {area
            ? <textarea rows={rows ?? 4} className="field resize-y" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
            : <input type={type ?? 'text'} className="field" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />}
    </label>
);

type Editing = { kind: 'p' | 'j'; key: string } | null;

export const AdminPage: React.FC = () => {
    const [token, setToken] = useState(() => { try { return localStorage.getItem(KEY) ?? ''; } catch { return ''; } });
    const [authed, setAuthed] = useState(false);
    const [data, setData] = useState<DynamicContent>({ projects: [], journey: [] });
    const [sha, setSha] = useState<string>();
    const [busy, setBusy] = useState(false);
    const [msg, setMsg] = useState('');
    const [tab, setTab] = useState<'projects' | 'journey'>('projects');
    const [pf, setPf] = useState(noProj);
    const [jf, setJf] = useState(noJour);
    const [editing, setEditing] = useState<Editing>(null);
    const [ef, setEf] = useState<Record<string, string>>({});
    const [draftP, setDraftP] = useState<Record<string, number>>({});
    const [draftJ, setDraftJ] = useState<Record<string, number>>({});

    const run = async (fn: () => Promise<void>) => {
        setBusy(true);
        setMsg('');
        try { await fn(); } catch (e) { setMsg((e as Error).message); } finally { setBusy(false); }
    };

    const publish = async (next: DynamicContent, message: string) => {
        setSha(await writeRemote(token, next, sha, message));
        setData(next);
    };

    const connect = (t: string) => run(async () => {
        const r = await readRemote(t.trim());
        setData(r.content);
        setSha(r.sha);
        setToken(t.trim());
        setAuthed(true);
        try { localStorage.setItem(KEY, t.trim()); } catch { /* ignore */ }
    });

    // eslint-disable-next-line react-hooks/exhaustive-deps
    useEffect(() => { if (token) void connect(token); }, []);

    const disconnect = () => {
        try { localStorage.removeItem(KEY); } catch { /* ignore */ }
        setToken('');
        setAuthed(false);
        setEditing(null);
        setData({ projects: [], journey: [], hidden: [] });
    };

    const hidden = data.hidden ?? [];
    const projList = mergeProjects(data);
    const jourList = mergeJourney(data);

    const addProject = (e: React.FormEvent) => {
        e.preventDefault();
        if (!pf.github.trim() || !pf.live.trim()) { setMsg('GitHub Link And Live Link Are Required'); return; }
        void run(async () => {
            const p = await buildProject(pf.github, pf.live, token, pf);
            await publish({ ...data, projects: [...data.projects, p] }, `Add project: ${p.title}`);
            setPf(noProj);
            setMsg('Project Added Successfully');
        });
    };

    const removeProject = (id: string, title: string) => {
        if (!window.confirm(`Delete "${title}" From Portfolio?`)) return;
        void run(async () => {
            const dyn = data.projects.some((p) => p.id === id);
            await publish(dyn ? { ...data, projects: data.projects.filter((p) => p.id !== id) } : { ...data, hidden: [...hidden, id] }, 'Remove project');
            setEditing(null);
            setDraftP({});
            setMsg('Project Deleted');
        });
    };

    const startEditProject = (p: ProjectItem) => {
        setMsg('');
        setEditing({ kind: 'p', key: p.id });
        setEf({
            title: p.title ?? '', tagline: p.tagline ?? '', category: p.category ?? '', summary: p.summary ?? '',
            problem: p.problem ?? '', solution: p.solution ?? '',
            techStack: (p.techStack ?? []).join(', '), highlights: (p.highlights ?? []).join('\n'), architecture: (p.architecture ?? []).join('\n'),
            githubUrl: p.githubUrl ?? '', liveUrl: p.liveUrl ?? '', image: p.image ?? '',
            metrics: (p.metrics ?? []).map((m) => `${m.label}: ${m.value}`).join('\n'),
        });
    };

    const saveProject = (e: React.FormEvent) => {
        e.preventDefault();
        if (!editing) return;
        if (!ef.title.trim()) { setMsg('Title Is Required'); return; }
        const patch = {
            title: ef.title.trim(), tagline: ef.tagline.trim(), category: ef.category.trim(), summary: ef.summary.trim(),
            problem: ef.problem.trim(), solution: ef.solution.trim(),
            techStack: toList(ef.techStack), highlights: toLines(ef.highlights), architecture: toLines(ef.architecture),
            githubUrl: webUrl(ef.githubUrl), liveUrl: webUrl(ef.liveUrl), image: ef.image.trim(),
            metrics: toLines(ef.metrics).map((l) => { const i = l.indexOf(':'); return i < 0 ? { label: l, value: '' } : { label: l.slice(0, i).trim(), value: l.slice(i + 1).trim() }; }),
        };
        const id = editing.key;
        void run(async () => {
            const dyn = data.projects.some((p) => p.id === id);
            const next: DynamicContent = dyn
                ? { ...data, projects: data.projects.map((p) => (p.id === id ? ({ ...p, ...patch } as unknown as ProjectItem) : p)) }
                : { ...data, edits: { ...(data.edits ?? {}), [`p:${id}`]: patch } };
            await publish(next, `Edit project: ${patch.title}`);
            setEditing(null);
            setMsg('Project Updated');
        });
    };

    const addJourney = (e: React.FormEvent) => {
        e.preventDefault();
        if (!jf.period.trim() || !jf.role.trim() || !jf.organization.trim() || !jf.description.trim()) { setMsg('Period, Role, Organization And Description Are Required'); return; }
        void run(async () => {
            const m = { period: jf.period.trim(), role: jf.role.trim(), organization: jf.organization.trim(), location: jf.location.trim() || undefined, description: jf.description.trim() } as unknown as Milestone;
            await publish({ ...data, journey: [...data.journey, m] }, `Add journey: ${jf.role.trim()}`);
            setJf(noJour);
            setMsg('Journey Entry Added Successfully');
        });
    };

    const removeJourney = (en: JourneyEntry) => {
        if (!window.confirm(`Delete "${en.item.role}" From Journey?`)) return;
        void run(async () => {
            await publish(en.dynamic ? { ...data, journey: data.journey.filter((x) => journeyKey(x) !== en.key) } : { ...data, hidden: [...hidden, en.key] }, 'Remove journey entry');
            setEditing(null);
            setDraftJ({});
            setMsg('Journey Entry Deleted');
        });
    };

    const startEditJourney = (en: JourneyEntry) => {
        const m = en.item;
        setMsg('');
        setEditing({ kind: 'j', key: en.key });
        setEf({
            period: m.period ?? '', role: m.role ?? '', organization: m.organization ?? '', location: m.location ?? '',
            description: m.description ?? '', highlights: (m.highlights ?? []).join('\n'), type: m.type ?? 'industry', badgeColor: m.badgeColor ?? '',
        });
    };

    const saveJourney = (e: React.FormEvent) => {
        e.preventDefault();
        if (!editing) return;
        if (!ef.period.trim() || !ef.role.trim() || !ef.organization.trim() || !ef.description.trim()) { setMsg('Period, Role, Organization And Description Are Required'); return; }
        const patch = {
            period: ef.period.trim(), role: ef.role.trim(), organization: ef.organization.trim(), location: ef.location.trim(),
            description: ef.description.trim(), highlights: toLines(ef.highlights), type: ef.type, badgeColor: ef.badgeColor.trim() || '#3b4df0',
        };
        const key = editing.key;
        void run(async () => {
            const en = jourList.find((x) => x.key === key);
            const next: DynamicContent = en?.dynamic
                ? { ...data, journey: data.journey.map((x) => (journeyKey(x) === key ? ({ ...x, ...patch } as unknown as Milestone) : x)) }
                : { ...data, edits: { ...(data.edits ?? {}), [`j:${key}`]: patch } };
            const nk = journeyKey({ ...(en?.item ?? {}), ...patch } as unknown as Milestone);
            const jo = data.order?.journey;
            if (en?.dynamic && jo?.includes(key) && nk !== key) next.order = { ...(data.order ?? {}), journey: jo.map((k) => (k === key ? nk : k)) };
            await publish(next, `Edit journey: ${patch.role}`);
            setEditing(null);
            setMsg('Journey Entry Updated');
        });
    };

    const bump = (setD: React.Dispatch<React.SetStateAction<Record<string, number>>>, key: string, pos: number, n: number) =>
        setD((d) => ({ ...d, [key]: ((d[key] ?? pos) % n) + 1 }));
    const isDirty = (keys: string[], d: Record<string, number>) => keys.some((k, i) => d[k] !== undefined && d[k] !== i + 1);
    const resolve = (keys: string[], d: Record<string, number>) =>
        keys
            .map((k, i) => ({ k, i, w: (d[k] ?? i + 1) + (d[k] !== undefined && d[k] !== i + 1 ? (d[k] > i + 1 ? 0.5 : -0.5) : 0) }))
            .sort((a, b) => a.w - b.w || a.i - b.i)
            .map((x) => x.k);

    const saveOrderP = () => void run(async () => {
        await publish({ ...data, order: { ...(data.order ?? {}), projects: resolve(projList.map((p) => p.id), draftP) } }, 'Reorder projects');
        setDraftP({});
        setMsg('Order Saved');
    });
    const saveOrderJ = () => void run(async () => {
        await publish({ ...data, order: { ...(data.order ?? {}), journey: resolve(jourList.map((e) => e.key), draftJ) } }, 'Reorder journey');
        setDraftJ({});
        setMsg('Order Saved');
    });

    const Status = () => (msg ? <p role="status" className="text-sm text-[var(--ink-2)]">{msg}</p> : null);
    const Submit: React.FC<{ label: string; icon?: boolean }> = ({ label, icon = true }) => (
        <button type="submit" disabled={busy} className="btn btn-dark w-full disabled:opacity-60">
            {busy ? <><Loader2 className="h-4 w-4 animate-spin" />Working…</> : <>{icon && <Plus className="h-4 w-4" />}{label}</>}
        </button>
    );
    const Actions: React.FC<{ onEdit: () => void; onDelete: () => void; name: string }> = ({ onEdit, onDelete, name }) => {
        const b = 'grid h-9 w-9 place-items-center rounded-full border border-[var(--line-2)]';
        return (
            <span className="flex shrink-0 gap-1.5">
                <button onClick={onEdit} disabled={busy} className={b} aria-label={`Edit ${name}`} title="Edit"><Pencil className="h-4 w-4" /></button>
                <button onClick={onDelete} disabled={busy} className={b} aria-label={`Remove ${name}`} title="Delete"><Trash2 className="h-4 w-4" /></button>
            </span>
        );
    };
    const NumBtn: React.FC<{ n: number; changed: boolean; onTap: () => void; name: string }> = ({ n, changed, onTap, name }) => (
        <button type="button" onClick={onTap} disabled={busy} title="Tap to change position" aria-label={`Position of ${name}: ${n}. Tap to change`}
            className={`grid h-9 w-9 shrink-0 place-items-center rounded-full border font-mono text-sm font-medium ${changed ? 'border-[var(--ink)] bg-[var(--ink)] text-[var(--bg)]' : 'border-[var(--line-2)]'}`}>{n}</button>
    );
    const OrderBar: React.FC<{ dirty: boolean; onSave: () => void; onReset: () => void }> = ({ dirty, onSave, onReset }) => (
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-[var(--ink-3)]">
            <span>{dirty ? 'Order Changed. Save To Apply.' : 'Tap A Number To Change Its Position'}</span>
            {dirty && (
                <span className="flex gap-2">
                    <button type="button" onClick={onReset} disabled={busy} className="inline-flex items-center gap-1.5 rounded-full border border-[var(--line-2)] px-4 py-2 font-medium text-[var(--ink)]"><RotateCcw className="h-4 w-4" />Reset</button>
                    <button type="button" onClick={onSave} disabled={busy} className="inline-flex items-center gap-1.5 rounded-full border border-[var(--ink)] bg-[var(--ink)] px-4 py-2 font-medium text-[var(--bg)] disabled:opacity-60">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}Save Order</button>
                </span>
            )}
        </div>
    );
    const set = (k: string) => (v: string) => setEf((f) => ({ ...f, [k]: v }));
    const cancel = (
        <button type="button" onClick={() => { setEditing(null); setMsg(''); }} className="w-full rounded-full border border-[var(--line-2)] px-5 py-3 text-sm font-medium">Cancel</button>
    );

    return (
        <section className="section" aria-labelledby="portal-title">
            <div className="wrap max-w-3xl">
                <p className="eyebrow mb-4">Portal</p>
                <h1 id="portal-title" className="h2">Content <b>Portal.</b></h1>

                {!authed ? (
                    <form onSubmit={(e) => { e.preventDefault(); void connect(token); }} className={`${card} mt-10 space-y-5`}>
                        <Field label="GitHub Access Token" type="password" value={token} onChange={setToken} placeholder="github_pat_…" />
                        <button type="submit" disabled={busy || !token.trim()} className="btn btn-dark w-full disabled:opacity-60">
                            {busy ? <><Loader2 className="h-4 w-4 animate-spin" />Connecting…</> : 'Connect'}
                        </button>
                        <Status />
                    </form>
                ) : (
                    <div className="mt-10 space-y-8">
                        <div className="flex items-center justify-between gap-4">
                            <div className="flex gap-2">
                                {(['projects', 'journey'] as const).map((t) => (
                                    <button key={t} onClick={() => { setTab(t); setMsg(''); setEditing(null); setDraftP({}); setDraftJ({}); }} aria-pressed={tab === t} className={`rounded-full border px-5 py-2 text-sm font-medium capitalize ${tab === t ? 'border-[var(--ink)] bg-[var(--ink)] text-[var(--bg)]' : 'border-[var(--line-2)]'}`}>{t}</button>
                                ))}
                            </div>
                            <button onClick={disconnect} className="grid h-11 w-11 place-items-center rounded-full border border-[var(--line-2)]" aria-label="Disconnect" title="Disconnect"><LogOut className="h-4 w-4" /></button>
                        </div>

                        {tab === 'projects' ? (
                            <>
                                <form onSubmit={addProject} className={`${card} space-y-5`}>
                                    <Field label="GitHub Repository Link" value={pf.github} onChange={(v) => setPf({ ...pf, github: v })} placeholder="https://github.com/user/repo" />
                                    <Field label="Live Website Link" value={pf.live} onChange={(v) => setPf({ ...pf, live: v })} placeholder="https://my-project.vercel.app" />
                                    <details>
                                        <summary className="cursor-pointer text-sm font-medium text-[var(--ink-2)]">Optional Details</summary>
                                        <div className="mt-4 space-y-5">
                                            <Field label="Title" value={pf.title} onChange={(v) => setPf({ ...pf, title: v })} />
                                            <Field label="Category" value={pf.category} onChange={(v) => setPf({ ...pf, category: v })} />
                                            <Field label="Tagline" value={pf.tagline} onChange={(v) => setPf({ ...pf, tagline: v })} />
                                            <Field label="Summary" area value={pf.summary} onChange={(v) => setPf({ ...pf, summary: v })} />
                                        </div>
                                    </details>
                                    <Submit label="Add Project" />
                                    {!editing && <Status />}
                                </form>
                                <OrderBar dirty={isDirty(projList.map((p) => p.id), draftP)} onSave={saveOrderP} onReset={() => setDraftP({})} />
                                <ul className="space-y-3">
                                    {projList.map((p, i) => (editing?.kind === 'p' && editing.key === p.id ? (
                                        <li key={p.id} className={card}>
                                            <form onSubmit={saveProject} className="space-y-5">
                                                <Field label="Title" value={ef.title} onChange={set('title')} />
                                                <div className="grid gap-5 sm:grid-cols-2">
                                                    <Field label="Category" value={ef.category} onChange={set('category')} />
                                                    <Field label="Tagline" value={ef.tagline} onChange={set('tagline')} />
                                                </div>
                                                <Field label="Summary" area value={ef.summary} onChange={set('summary')} />
                                                <Field label="Problem" area rows={3} value={ef.problem} onChange={set('problem')} />
                                                <Field label="Solution" area rows={3} value={ef.solution} onChange={set('solution')} />
                                                <Field label="Tech Stack (Comma Separated)" value={ef.techStack} onChange={set('techStack')} />
                                                <Field label="Highlights (One Per Line)" area rows={4} value={ef.highlights} onChange={set('highlights')} />
                                                <Field label="Architecture (One Per Line)" area rows={4} value={ef.architecture} onChange={set('architecture')} />
                                                <Field label="Metrics (Label: Value, One Per Line)" area rows={3} value={ef.metrics} onChange={set('metrics')} />
                                                <Field label="GitHub Link" value={ef.githubUrl} onChange={set('githubUrl')} />
                                                <Field label="Live Website Link" value={ef.liveUrl} onChange={set('liveUrl')} />
                                                <Field label="Image URL" value={ef.image} onChange={set('image')} />
                                                <div className="grid gap-3 sm:grid-cols-2">
                                                    <Submit label="Save Changes" icon={false} />
                                                    {cancel}
                                                </div>
                                                <Status />
                                            </form>
                                        </li>
                                    ) : (
                                        <li key={p.id} className="flex items-center gap-3 rounded-2xl border border-[var(--line)] p-4">
                                            <NumBtn n={draftP[p.id] ?? i + 1} changed={draftP[p.id] !== undefined && draftP[p.id] !== i + 1} name={p.title} onTap={() => bump(setDraftP, p.id, i + 1, projList.length)} />
                                            <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{p.title}</span><span className="block truncate text-sm text-[var(--ink-3)]">{p.githubUrl}</span></span>
                                            <Actions name={p.title} onEdit={() => startEditProject(p)} onDelete={() => removeProject(p.id, p.title)} />
                                        </li>
                                    )))}
                                </ul>
                            </>
                        ) : (
                            <>
                                <form onSubmit={addJourney} className={`${card} space-y-5`}>
                                    <div className="grid gap-5 sm:grid-cols-2">
                                        <Field label="Period" value={jf.period} onChange={(v) => setJf({ ...jf, period: v })} placeholder="Jan 2026 — Present" />
                                        <Field label="Location (Optional)" value={jf.location} onChange={(v) => setJf({ ...jf, location: v })} />
                                        <Field label="Role" value={jf.role} onChange={(v) => setJf({ ...jf, role: v })} />
                                        <Field label="Organization" value={jf.organization} onChange={(v) => setJf({ ...jf, organization: v })} />
                                    </div>
                                    <Field label="Description" area value={jf.description} onChange={(v) => setJf({ ...jf, description: v })} />
                                    <Submit label="Add Journey Entry" />
                                    {!editing && <Status />}
                                </form>
                                <OrderBar dirty={isDirty(jourList.map((e) => e.key), draftJ)} onSave={saveOrderJ} onReset={() => setDraftJ({})} />
                                <ul className="space-y-3">
                                    {jourList.map((en, i) => (editing?.kind === 'j' && editing.key === en.key ? (
                                        <li key={en.key} className={card}>
                                            <form onSubmit={saveJourney} className="space-y-5">
                                                <div className="grid gap-5 sm:grid-cols-2">
                                                    <Field label="Period" value={ef.period} onChange={set('period')} />
                                                    <Field label="Location" value={ef.location} onChange={set('location')} />
                                                    <Field label="Role" value={ef.role} onChange={set('role')} />
                                                    <Field label="Organization" value={ef.organization} onChange={set('organization')} />
                                                </div>
                                                <Field label="Description" area value={ef.description} onChange={set('description')} />
                                                <Field label="Highlights (One Per Line)" area rows={4} value={ef.highlights} onChange={set('highlights')} />
                                                <div className="grid gap-5 sm:grid-cols-2">
                                                    <label className="block">
                                                        <span className="mb-1.5 block text-sm font-medium">Type</span>
                                                        <select className="field" value={ef.type} onChange={(e) => set('type')(e.target.value)}>
                                                            {JTYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                                                        </select>
                                                    </label>
                                                    <Field label="Badge Color" value={ef.badgeColor} onChange={set('badgeColor')} placeholder="#3b4df0" />
                                                </div>
                                                <div className="grid gap-3 sm:grid-cols-2">
                                                    <Submit label="Save Changes" icon={false} />
                                                    {cancel}
                                                </div>
                                                <Status />
                                            </form>
                                        </li>
                                    ) : (
                                        <li key={en.key} className="flex items-center gap-3 rounded-2xl border border-[var(--line)] p-4">
                                            <NumBtn n={draftJ[en.key] ?? i + 1} changed={draftJ[en.key] !== undefined && draftJ[en.key] !== i + 1} name={en.item.role} onTap={() => bump(setDraftJ, en.key, i + 1, jourList.length)} />
                                            <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{en.item.role}</span><span className="block truncate text-sm text-[var(--ink-3)]">{en.item.period}</span></span>
                                            <Actions name={en.item.role} onEdit={() => startEditJourney(en)} onDelete={() => removeJourney(en)} />
                                        </li>
                                    )))}
                                </ul>
                            </>
                        )}
                    </div>
                )}
            </div>
        </section>
    );
};