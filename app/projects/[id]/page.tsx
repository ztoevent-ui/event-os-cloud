'use client';

import React, { useState, useEffect, use } from 'react';
import { supabase } from '@/lib/supabaseClient';
import Link from 'next/link';
import { PrintReportButton } from '../components/ProjectModals';
import MeetingNotesPanel from '../components/MeetingNotesPanel';
import {
    computeEventPowerSummary,
    fetchVendorPowerSubmissions,
    getVendorPowerConfig,
    upsertVendorPowerConfig,
    type VendorPowerConfig,
    type VendorPowerSubmission,
} from '../vendorPower';

const fmt = (d?: string) =>
    d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : null;

const MODULES = [
    { label: 'Tasks',          icon: 'fa-check-double',          path: '/tasks',          desc: 'Deliverables & board',        color: '#3b82f6', tag: 'EXEC' },
    { label: 'Timeline',       icon: 'fa-timeline',              path: '/timelines',      desc: 'Project milestones',          color: '#8b5cf6', tag: 'PLAN' },
    { label: 'Schedule',       icon: 'fa-calendar-days',         path: '/schedule',       desc: 'Day-of dispatch cues',        color: 'var(--c-accent)', tag: 'OPS'  },
    { label: 'Live Program',   icon: 'fa-list-ol',               path: '/program',        desc: 'Sequence & production cues',  color: '#10b981', tag: 'LIVE' },
    { label: 'Budget',         icon: 'fa-file-invoice-dollar',   path: '/budget',         desc: 'P&L & expense tracking',     color: 'var(--c-accent-2)', tag: 'FIN'  },
    { label: 'Vendors',        icon: 'fa-truck-fast',            path: '/vendors',        desc: 'Supplier contacts',           color: '#06b6d4', tag: 'OPS'  },
    { label: 'Venue Layout',   icon: 'fa-map',                   path: '/venue-layout',   desc: '2D floor plan',              color: '#ec4899', tag: 'SPACE'},
    { label: '3D Stage',       icon: 'fa-cube',                  path: '/stage-layout',   desc: 'Stage visualizer',           color: 'var(--c-accent-bright)', tag: 'SPACE'},
    { label: 'Registration',   icon: 'fa-id-card',               path: '/registration',   desc: 'Participant management',     color: '#a855f7', tag: 'REG'  },
    { label: 'Guests',         icon: 'fa-users',                 path: '/guests',         desc: 'Guest list & seating',       color: '#14b8a6', tag: 'REG'  },
    { label: 'Visitor Leads',  icon: 'fa-id-badge',              path: '/visitor-leads',  desc: 'Booth check-in & lead data', color: '#39FF14', tag: 'REG'  },
    { label: 'Lucky Draw',     icon: 'fa-gift',                  path: '/lucky-draw',     desc: 'Isolated wheel, QR & rules', color: '#f59e0b', tag: 'LIVE' },
    { label: 'Auction',        icon: 'fa-gavel',                 path: '/auction',        desc: 'Live auction control',       color: '#f59e0b', tag: 'LIVE' },
    { label: 'PTW',            icon: 'fa-file-signature',        path: '/ptw',            desc: 'Permit To Work documents',   color: '#ef4444', tag: 'DOC'  },
];

export default function ProjectDashboard({ params }: { params: Promise<{ id: string }> }) {
    const { id } = use(params);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const [project, setProject] = useState<any>(null);
    const [stats, setStats] = useState({ pending: 0, critical: 0, done: 0, expenses: 0, enquiries: 0 });
    const [powerConfig, setPowerConfig] = useState<VendorPowerConfig | null>(null);
    const [powerSubs, setPowerSubs] = useState<VendorPowerSubmission[]>([]);
    const [copiedPowerLink, setCopiedPowerLink] = useState(false);
    const [loading, setLoading] = useState(true);
    const [editOpen, setEditOpen] = useState(false);
    const [editData, setEditData] = useState<any>(null);
    const [saving, setSaving] = useState(false);
    const [userRole, setUserRole] = useState<string | null>(null);

    useEffect(() => { fetchData(); }, [id]);

    const fetchData = async () => {
        setLoading(true);
        const { data: p } = await supabase.from('projects').select('*').eq('id', id).single();
        setProject(p);
        const [
            { count: pending },
            { count: critical },
            { count: done },
            { data: budgetItems },
            { count: enquiries },
            vpCfg,
            vpSubs,
        ] = await Promise.all([
            supabase.from('tasks').select('*', { count: 'exact', head: true }).eq('project_id', id).neq('status', 'done'),
            supabase.from('tasks').select('*', { count: 'exact', head: true }).eq('project_id', id).eq('priority', 'critical').neq('status', 'done'),
            supabase.from('tasks').select('*', { count: 'exact', head: true }).eq('project_id', id).eq('status', 'done'),
            supabase.from('budgets').select('amount,type').eq('project_id', id),
            supabase.from('consulting_forms').select('*', { count: 'exact', head: true }).eq('project_id', id),
            getVendorPowerConfig(id),
            fetchVendorPowerSubmissions(id),
        ]);
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const exp = budgetItems?.filter((b: any) => b.type === 'expense').reduce((s: number, b: any) => s + Number(b.amount), 0) ?? 0;
        setStats({ pending: pending ?? 0, critical: critical ?? 0, done: done ?? 0, expenses: exp, enquiries: enquiries ?? 0 });
        setPowerConfig(vpCfg);
        setPowerSubs(vpSubs);
        
        const { data: { user } } = await supabase.auth.getUser();
        if (user) {
            const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single();
            if (profile) setUserRole(profile.role);
        }
        
        setLoading(false);
    };

    const openEdit = () => {
        setEditData({
            name: project?.name || '',
            type: project?.type || 'corporate',
            venue: project?.venue || '',
            start_date: project?.start_date || '',
            end_date: project?.end_date || '',
            status: project?.status || 'planning',
            needVendorPowerLink: !!powerConfig?.enabled,
            gensetKva: String(powerConfig?.genset_kva ?? 30),
        });
        setEditOpen(true);
    };

    const saveEdit = async () => {
        if (!editData.name.trim()) return;
        setSaving(true);
        const { error } = await supabase.from('projects').update({
            name: editData.name.trim(),
            type: editData.type,
            venue: editData.venue || null,
            start_date: editData.start_date || null,
            end_date: editData.end_date || null,
            status: editData.status,
        }).eq('id', id);
        if (error) { setSaving(false); alert('Save failed: ' + error.message); return; }

        if (editData.needVendorPowerLink || powerConfig) {
            const updatedCfg = await upsertVendorPowerConfig(
                id,
                {
                    enabled: !!editData.needVendorPowerLink,
                    genset_kva: parseFloat(editData.gensetKva) || 0,
                },
                editData.name.trim()
            );
            setPowerConfig(updatedCfg);
        }
        setSaving(false);
        setProject({ ...project, ...editData });
        setEditOpen(false);
    };

    if (loading) return (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 400, gap: 12 }}>
            <div style={{
                width: 32, height: 32,
                border: '2px solid rgb(var(--c-accent-rgb) / 0.15)',
                borderTopColor: 'var(--c-accent)',
                borderRadius: '50%',
                animation: 'spin 0.8s linear infinite',
            }} />
            <span style={{ color: 'rgb(var(--c-ink-rgb) / 0.3)', fontSize: 14 }}>Loading...</span>
            <style jsx>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
        </div>
    );

    const today = new Date();
    const endDate = project?.end_date ? new Date(project.end_date) : null;
    const diffDays = endDate ? Math.ceil((endDate.getTime() - today.getTime()) / 86400000) : null;
    const isEnded = diffDays != null && diffDays <= 0;
    const total = stats.pending + stats.done;
    const progress = total > 0 ? Math.round((stats.done / total) * 100) : 0;

    const kpis = [
        {
            label: 'Tactical Tasks',
            val: stats.pending,
            sub: stats.critical > 0 ? `${stats.critical} Critical` : 'All Clear',
            icon: 'fa-check-double',
            color: 'var(--c-accent-bright)',
            href: `/projects/${id}/tasks`,
        },
        userRole === 'intern' ? null : {
            label: 'Treasury Flow',
            val: `RM ${stats.expenses.toLocaleString()}`,
            sub: 'Capital Allocated',
            icon: 'fa-receipt',
            color: 'var(--c-accent-2)',
            href: `/projects/${id}/budget`,
        },
        {
            label: 'Days Remaining',
            val: diffDays != null && !isEnded ? diffDays : isEnded ? '—' : 'TBD',
            sub: isEnded ? 'Mission Complete' : 'Cycle Time',
            icon: 'fa-hourglass-half',
            color: 'var(--c-accent-bright)',
            href: null,
        },
        {
            label: 'Enquiries',
            val: stats.enquiries,
            sub: 'Inbound Leads',
            icon: 'fa-envelope',
            color: '#a855f7',
            href: null,
        },
    ].filter(Boolean);

    const visibleModules = MODULES.filter(mod => {
        if (userRole === 'intern' && mod.label === 'Budget') return false;
        if (project?.type === 'wedding' && ['Timeline', 'Registration', 'Auction'].includes(mod.label)) return false;
        return true;
    });

    return (
        <div className="page-transition" style={{ display: 'flex', flexDirection: 'column', gap: 40 }}>

            {/* ── Hero Card ── */}
            <div className="zto-card" style={{ position: 'relative', overflow: 'hidden' }}>
                {/* Background glow */}
                <div style={{
                    position: 'absolute', top: -60, right: -60,
                    width: 300, height: 300,
                    background: 'var(--c-accent)', filter: 'blur(100px)', opacity: 0.08,
                    borderRadius: '50%', pointerEvents: 'none',
                }} />

                {/* Top row: badges + actions inline */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginBottom: 20, position: 'relative', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                        <span className="zto-badge zto-badge-lime">
                            <span className="zto-pulse-dot lime" />
                            {project?.status || 'PLANNING'}
                        </span>
                        {project?.type === 'wedding' && (
                            <span className="zto-badge" style={{ background: 'rgb(var(--c-accent-2-rgb) / 0.08)', border: '1px solid rgb(var(--c-accent-2-rgb) / 0.3)', color: 'var(--c-accent-2)' }}>
                                <i className="fa-solid fa-rings-wedding" style={{ fontSize: 8 }} /> Wedding
                            </span>
                        )}
                        {(project?.type === 'sports' || project?.type === 'tournament') && (
                            <span className="zto-badge zto-badge-blue">
                                <i className="fa-solid fa-trophy" style={{ fontSize: 8 }} /> Tournament
                            </span>
                        )}
                    </div>
                    {/* Actions — now inline, wrap-safe on mobile */}
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexShrink: 0 }}>
                        <button onClick={openEdit} className="zto-btn zto-btn-ghost" style={{ fontSize: 12, padding: '6px 14px' }}>
                            <i className="fa-regular fa-pen-to-square" /> Edit
                        </button>
                        <PrintReportButton title="Project Summary" />
                    </div>
                </div>

                <h1 style={{
                    fontSize: 'clamp(2rem, 5vw, 3.5rem)',
                    fontWeight: 800,
                    color: 'var(--c-ink)',
                    letterSpacing: '-0.02em',
                    lineHeight: 1,
                    textTransform: 'uppercase',
                    marginBottom: 24,
                    position: 'relative',
                }}>
                    {project?.name || 'Untitled Project'}
                </h1>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 32, marginBottom: 32, position: 'relative' }}>
                    {project?.venue && (
                        <div>
                            <div className="zto-label" style={{ marginBottom: 4 }}>Location</div>
                            <div style={{ fontSize: 14, fontWeight: 600, color: 'rgb(var(--c-ink-rgb) / 0.8)' }}>
                                📍 {project.venue}
                            </div>
                        </div>
                    )}
                    <div>
                        <div className="zto-label" style={{ marginBottom: 4 }}>Execution Period</div>
                        <div style={{ fontSize: 14, fontWeight: 600, color: 'rgb(var(--c-ink-rgb) / 0.8)' }}>
                            {fmt(project?.start_date)} — {fmt(project?.end_date)}
                        </div>
                    </div>
                    {diffDays != null && !isEnded && (
                        <div>
                            <div className="zto-label" style={{ marginBottom: 4 }}>T-Minus</div>
                            <div style={{ fontSize: 28, fontWeight: 800, color: 'var(--c-accent-2)', lineHeight: 1 }}>
                                {diffDays} <span style={{ fontSize: 11, color: 'rgb(var(--c-ink-rgb) / 0.3)', fontWeight: 700 }}>DAYS</span>
                            </div>
                        </div>
                    )}
                </div>

                {/* Progress Bar */}
                {total > 0 && (
                    <div style={{ position: 'relative' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
                            <div className="zto-label">Operational Readiness</div>
                            <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--c-accent-2)' }}>{progress}% — {stats.done}/{total} Tasks</span>
                        </div>
                        <div style={{ height: 6, background: 'rgb(var(--c-ink-rgb) / 0.06)', borderRadius: 999, overflow: 'hidden' }}>
                            <div style={{
                                height: '100%',
                                width: `${progress}%`,
                                background: 'linear-gradient(90deg, var(--c-accent), var(--c-accent-bright))',
                                borderRadius: 999,
                                boxShadow: '0 0 16px rgb(var(--c-accent-rgb) / 0.5)',
                                transition: 'width 1s ease-out',
                            }} />
                        </div>
                    </div>
                )}

            </div>

            {/* ── KPI Row ── */}
            <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(min(160px, 100%), 1fr))',
                gap: 16,
            }}>
                {kpis.map((card, idx) => {
                    const inner = (
                        <div className="zto-card zto-card-sm" key={card.label} style={{
                            height: '100%',
                            display: 'flex',
                            flexDirection: 'column',
                            cursor: card.href ? 'pointer' : 'default',
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
                                <span style={{ width: 6, height: 6, borderRadius: '50%', background: card.color, boxShadow: `0 0 8px ${card.color}`, flexShrink: 0 }} />
                                <span className="zto-label">{card.label}</span>
                            </div>
                            <div style={{ fontSize: '2rem', fontWeight: 800, color: 'var(--c-ink)', lineHeight: 1, marginBottom: 6, letterSpacing: '-0.02em' }}>
                                {card.val}
                            </div>
                            <div className="zto-desc" style={{ fontSize: 11, marginTop: 'auto' }}>{card.sub}</div>
                        </div>
                    );
                    return card.href
                        ? <Link key={card.label} href={card.href} style={{ textDecoration: 'none' }}>{inner}</Link>
                        : <div key={card.label}>{inner}</div>;
                })}
            </div>

            {/* ── Vendor Power & Equipment Link Card ── */}
            {powerConfig?.enabled && (() => {
                const pSum = computeEventPowerSummary(powerSubs, powerConfig);
                const sharePath = `/share/vendor-power/${powerConfig.token}`;
                const fullShareUrl = typeof window !== 'undefined' ? `${window.location.origin}${sharePath}` : sharePath;
                return (
                    <div className="zto-card" style={{ padding: 24, borderColor: 'rgba(245, 158, 11, 0.35)', background: 'linear-gradient(135deg, rgba(245,158,11,0.07), rgba(10,10,12,0.85))' }}>
                        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
                            <div style={{ minWidth: 0 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                                    <span style={{ padding: '2px 8px', borderRadius: 999, background: 'rgba(16,185,129,0.15)', border: '1px solid rgba(16,185,129,0.3)', color: '#34d399', fontSize: 10, fontWeight: 800, textTransform: 'uppercase' }}>
                                        Public Form Live
                                    </span>
                                    <span style={{ fontSize: 12, fontWeight: 700, color: '#fbbf24' }}>
                                        {pSum.vendorCount} Stalls · {pSum.totalKw} kW · {pSum.totalCircuits} Circuits Needed
                                    </span>
                                </div>
                                <div style={{ fontSize: 16, fontWeight: 800, color: 'var(--c-ink)' }}>
                                    <i className="fa-solid fa-bolt" style={{ color: '#f59e0b', marginRight: 8 }} />
                                    Vendor Electrical Load &amp; Equipment Link
                                </div>
                                <div style={{ fontSize: 12, fontFamily: 'monospace', color: 'rgb(var(--c-ink-rgb) / 0.55)', marginTop: 4 }}>
                                    {fullShareUrl}
                                </div>
                            </div>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                                <button
                                    type="button"
                                    onClick={() => {
                                        navigator.clipboard.writeText(fullShareUrl);
                                        setCopiedPowerLink(true);
                                        setTimeout(() => setCopiedPowerLink(false), 1600);
                                    }}
                                    className="zto-btn zto-btn-ghost"
                                    style={{ fontSize: 12, padding: '8px 14px' }}
                                >
                                    <i className={`fa-solid ${copiedPowerLink ? 'fa-check' : 'fa-link'}`} />
                                    {copiedPowerLink ? 'Copied!' : 'Copy Vendor Link'}
                                </button>
                                <Link href={`/projects/${id}/vendors?tab=power`} className="zto-btn zto-btn-primary" style={{ textDecoration: 'none', fontSize: 12, padding: '8px 16px' }}>
                                    <i className="fa-solid fa-gauge-high" /> Power Load Hub
                                </Link>
                            </div>
                        </div>
                    </div>
                );
            })()}

            {/* ── Meeting Notes ── */}
            <div>
                <MeetingNotesPanel project={project} />
            </div>

            {/* ── Mission Modules ── */}
            <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20, paddingBottom: 16, borderBottom: '1px solid rgb(var(--c-ink-rgb) / 0.05)' }}>
                    <h2 className="zto-label">Mission Command Center</h2>
                    <span style={{
                        fontSize: 9, fontWeight: 700,
                        background: 'rgb(var(--c-accent-rgb) / 0.1)', border: '1px solid rgb(var(--c-accent-rgb) / 0.25)',
                        color: 'var(--c-accent-bright)', padding: '2px 8px', borderRadius: 999,
                    }}>{visibleModules.length}</span>
                </div>

                <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(min(140px, 100%), 1fr))',
                    gap: 14,
                }}>
                    {visibleModules.map(mod => (
                        <Link key={mod.path} href={`/projects/${id}${mod.path}`} style={{ textDecoration: 'none' }}>
                            <div className="zto-card zto-card-sm" style={{
                                display: 'flex', flexDirection: 'column', cursor: 'pointer',
                                height: '100%', transition: 'all 0.25s ease',
                            }}
                                onMouseEnter={e => {
                                    (e.currentTarget as HTMLDivElement).style.transform = 'translateY(-3px)';
                                    (e.currentTarget as HTMLDivElement).style.borderColor = `color-mix(in srgb, ${mod.color} 31%, transparent)`;
                                }}
                                onMouseLeave={e => {
                                    (e.currentTarget as HTMLDivElement).style.transform = '';
                                    (e.currentTarget as HTMLDivElement).style.borderColor = '';
                                }}
                            >
                                <div style={{
                                    width: 40, height: 40, borderRadius: 12,
                                    background: `color-mix(in srgb, ${mod.color} 6%, transparent)`,
                                    border: `1px solid color-mix(in srgb, ${mod.color} 15%, transparent)`,
                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                    fontSize: 16, color: mod.color,
                                    marginBottom: 16,
                                }}>
                                    <i className={`fa-solid ${mod.icon}`} />
                                </div>

                                <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--c-ink)', marginBottom: 6 }}>{mod.label}</div>
                                <div className="zto-desc" style={{ fontSize: 11 }}>{mod.desc}</div>

                                <div style={{ marginTop: 'auto', paddingTop: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <span style={{
                                        fontSize: 8, fontWeight: 700,
                                        padding: '2px 7px', borderRadius: 999,
                                        background: 'rgb(var(--c-ink-rgb) / 0.04)',
                                        border: '1px solid rgb(var(--c-ink-rgb) / 0.08)',
                                        color: 'rgb(var(--c-ink-rgb) / 0.3)',
                                        textTransform: 'uppercase', letterSpacing: '0.1em',
                                    }}>
                                        {mod.tag}
                                    </span>
                                    <i className="fa-solid fa-chevron-right" style={{ fontSize: 10, color: 'rgb(var(--c-ink-rgb) / 0.2)' }} />
                                </div>
                            </div>
                        </Link>
                    ))}
                </div>
            </div>

            {/* ── Edit Modal ── */}
            {editOpen && editData && (
                <div style={{ position: 'fixed', inset: 0, zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
                    <div onClick={() => setEditOpen(false)} style={{ position: 'absolute', inset: 0, background: 'rgb(var(--c-canvas-rgb) / 0.85)', backdropFilter: 'blur(8px)' }} />
                    <div className="zto-card page-transition" style={{ position: 'relative', width: '100%', maxWidth: 520, zIndex: 10 }}>
                        <button onClick={() => setEditOpen(false)} className="zto-btn zto-btn-ghost" style={{ position: 'absolute', top: 16, right: 16, padding: '6px 10px' }}>
                            <i className="fa-solid fa-xmark" />
                        </button>
                        <h2 style={{ fontSize: 18, fontWeight: 700, color: 'var(--c-ink)', marginBottom: 4 }}>Edit Project</h2>
                        <p className="zto-desc" style={{ marginBottom: 24, paddingBottom: 20, borderBottom: '1px solid rgb(var(--c-ink-rgb) / 0.07)' }}>Update basic project information.</p>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                            <div>
                                <label className="zto-label" style={{ display: 'block', marginBottom: 6 }}>Project Name *</label>
                                <input className="zto-input" value={editData.name} onChange={e => setEditData({ ...editData, name: e.target.value })} />
                            </div>
                            <div>
                                <label className="zto-label" style={{ display: 'block', marginBottom: 6 }}>Type</label>
                                <select className="zto-select" value={editData.type} onChange={e => setEditData({ ...editData, type: e.target.value })}>
                                    <option value="corporate" style={{ background: 'var(--c-surface-solid)' }}>Corporate</option>
                                    <option value="wedding" style={{ background: 'var(--c-surface-solid)' }}>Wedding</option>
                                    <option value="wedding_fair" style={{ background: 'var(--c-surface-solid)' }}>Wedding Fair</option>
                                    <option value="sports" style={{ background: 'var(--c-surface-solid)' }}>Sports / Tournament</option>
                                    <option value="dinner" style={{ background: 'var(--c-surface-solid)' }}>Gala Banquet</option>
                                    <option value="other" style={{ background: 'var(--c-surface-solid)' }}>Other</option>
                                </select>
                            </div>
                            <div>
                                <label className="zto-label" style={{ display: 'block', marginBottom: 6 }}>Status</label>
                                <select className="zto-select" value={editData.status} onChange={e => setEditData({ ...editData, status: e.target.value })}>
                                    <option value="planning" style={{ background: 'var(--c-surface-solid)' }}>Planning</option>
                                    <option value="active" style={{ background: 'var(--c-surface-solid)' }}>Active</option>
                                    <option value="completed" style={{ background: 'var(--c-surface-solid)' }}>Completed</option>
                                </select>
                            </div>
                            <div>
                                <label className="zto-label" style={{ display: 'block', marginBottom: 6 }}>Venue</label>
                                <input className="zto-input" value={editData.venue} onChange={e => setEditData({ ...editData, venue: e.target.value })} placeholder="e.g. Parkcity Evenue" />
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                                <div>
                                    <label className="zto-label" style={{ display: 'block', marginBottom: 6 }}>Start Date</label>
                                    <input type="date" className="zto-input" value={editData.start_date} onChange={e => setEditData({ ...editData, start_date: e.target.value })} style={{ colorScheme: 'dark' }} />
                                </div>
                                <div>
                                    <label className="zto-label" style={{ display: 'block', marginBottom: 6 }}>End Date</label>
                                    <input type="date" className="zto-input" value={editData.end_date} onChange={e => setEditData({ ...editData, end_date: e.target.value })} style={{ colorScheme: 'dark' }} />
                                </div>
                            </div>
                            <div style={{ padding: 12, borderRadius: 12, background: 'rgb(var(--c-ink-rgb) / 0.04)', border: '1px solid rgb(var(--c-ink-rgb) / 0.1)' }}>
                                <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}>
                                    <input
                                        type="checkbox"
                                        checked={!!editData.needVendorPowerLink}
                                        onChange={e => setEditData({ ...editData, needVendorPowerLink: e.target.checked })}
                                        style={{ accentColor: '#f59e0b', width: 15, height: 15 }}
                                    />
                                    <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--c-ink)' }}>
                                        Need Vendor Equipment Registration Link?
                                    </span>
                                </label>
                                {editData.needVendorPowerLink && (
                                    <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 10 }}>
                                        <span style={{ fontSize: 11, color: 'rgb(var(--c-ink-rgb) / 0.6)' }}>Generator Size (kVA):</span>
                                        <input
                                            type="number"
                                            min={0}
                                            className="zto-input"
                                            value={editData.gensetKva}
                                            onChange={e => setEditData({ ...editData, gensetKva: e.target.value })}
                                            style={{ maxWidth: 100, padding: '6px 10px', fontSize: 12 }}
                                        />
                                    </div>
                                )}
                            </div>
                        </div>

                        <div style={{ display: 'flex', gap: 10, marginTop: 24 }}>
                            <button onClick={() => setEditOpen(false)} className="zto-btn zto-btn-ghost" style={{ flex: 1 }}>Cancel</button>
                            <button onClick={saveEdit} disabled={saving} className="zto-btn zto-btn-primary" style={{ flex: 2 }}>
                                {saving ? <><i className="fa-solid fa-circle-notch fa-spin" /> Saving...</> : <><i className="fa-solid fa-floppy-disk" /> Save Changes</>}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            <style jsx global>{`
                @media print {
                    @page { size: A4 portrait; margin: 15mm; }
                    html, body { background: white !important; color: black !important; }
                    .print\\:hidden, nav, header, footer, button { display: none !important; }
                }
            `}</style>
        </div>
    );
}
