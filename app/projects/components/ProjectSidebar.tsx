'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabaseClient';

const NAV_ITEMS = [
    { label: 'Dashboard',         path: '',               icon: 'fa-solid fa-chart-line' },
    { label: 'Tasks',             path: '/tasks',         icon: 'fa-solid fa-list-check' },
    { label: 'Timeline',          path: '/timelines',     icon: 'fa-solid fa-clock' },
    { label: 'Schedule',          path: '/schedule',      icon: 'fa-solid fa-calendar-days' },
    { label: 'Tentative Program', path: '/program',       icon: 'fa-solid fa-clipboard-list' },
    { label: 'Budget',            path: '/budget',        icon: 'fa-solid fa-wallet' },
    { label: 'Vendors',           path: '/vendors',       icon: 'fa-solid fa-truck-fast' },
    { label: 'Packing List',      path: '/packing-list',  icon: 'fa-solid fa-box-open' },
    { label: 'Venue',             path: '/venue-layout',  icon: 'fa-solid fa-map-location-dot' },
    { label: '3D Stage',          path: '/stage-layout',  icon: 'fa-solid fa-cube' },
    { label: 'Registration',      path: '/registration',  icon: 'fa-solid fa-users' },
    { label: 'Lucky Draw',        path: '/lucky-draw',    icon: 'fa-solid fa-gift' },
    { label: 'Auction',           path: '/auction',       icon: 'fa-solid fa-gavel' },
];

export default function ProjectSidebar({
    projectId,
    projectName,
    projectStatus,
    isTournament,
    projectType,
}: {
    projectId: string;
    projectName: string;
    projectStatus: string;
    isTournament: boolean;
    projectType?: string;
}) {
    const pathname = usePathname();
    const isHiddenScreen = pathname.endsWith('/display') || pathname.endsWith('/lucky-draw');

    const base = `/projects/${projectId}`;
    const [mobileOpen, setMobileOpen] = useState(false);
    const [userRole, setUserRole] = useState<string | null>(null);

    useEffect(() => {
        const fetchRole = async () => {
            const { data: { user } } = await supabase.auth.getUser();
            if (user) {
                const { data } = await supabase.from('profiles').select('role').eq('id', user.id).single();
                if (data) setUserRole(data.role);
            }
        };
        fetchRole();
    }, []);

    const filteredNavItems = NAV_ITEMS.filter(item => {
        if (item.label === 'Budget' && userRole === 'intern') return false;
        if (projectType === 'wedding' && ['Timeline', 'Registration', 'Auction'].includes(item.label)) return false;
        return true;
    });

    const allItems = isTournament
        ? [...filteredNavItems, { label: 'Tournament Page', path: '/registration#tournament', icon: 'fa-solid fa-globe' }]
        : filteredNavItems;

    // Sync data attribute on shell for CSS-driven drawer
    useEffect(() => {
        const shell = document.querySelector('.zto-shell');
        if (shell) {
            shell.setAttribute('data-sidebar-open', mobileOpen ? 'true' : 'false');
        }
        // Lock body scroll when open
        document.body.style.overflow = mobileOpen ? 'hidden' : '';
        return () => { document.body.style.overflow = ''; };
    }, [mobileOpen]);

    // Close on route change
    useEffect(() => {
        setMobileOpen(false);
    }, [pathname]);

    const navContent = (
        <>
            {/* ── Logo Header ── */}
            <div style={{
                height: 68,
                display: 'flex',
                alignItems: 'center',
                padding: '0 20px',
                borderBottom: '1px solid rgb(var(--c-ink-rgb) / 0.06)',
                flexShrink: 0,
                gap: 12,
            }}>
                <Link
                    href="/projects"
                    style={{ display: 'flex', alignItems: 'center', gap: 12, textDecoration: 'none', flex: 1, minWidth: 0 }}
                >
                    <img
                        src="https://zihjzbweasaqqbwilshx.supabase.co/storage/v1/object/public/logo/icon.png.JPG"
                        alt="ZTO"
                        style={{ width: 30, height: 30, borderRadius: 8, objectFit: 'cover', flexShrink: 0 }}
                    />
                    <span style={{
                        color: 'var(--c-ink)',
                        fontWeight: 700,
                        fontSize: 15,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                    }}>
                        ZTO Event OS
                    </span>
                </Link>
                {/* Close button inside drawer on mobile */}
                <button
                    className="zto-mobile-topbar"
                    onClick={() => setMobileOpen(false)}
                    style={{
                        background: 'rgb(var(--c-ink-rgb) / 0.06)',
                        border: '1px solid rgb(var(--c-ink-rgb) / 0.1)',
                        borderRadius: 8,
                        color: 'rgb(var(--c-ink-rgb) / 0.5)',
                        width: 32, height: 32,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        cursor: 'pointer', flexShrink: 0, fontSize: 14,
                    }}
                    aria-label="Close menu"
                >
                    <i className="fa-solid fa-xmark" />
                </button>
            </div>

            {/* ── Project Context ── */}
            <div style={{
                padding: '20px',
                borderBottom: '1px solid rgb(var(--c-ink-rgb) / 0.06)',
                flexShrink: 0,
            }}>
                <div className="zto-label" style={{ marginBottom: 8 }}>
                    Current Project
                </div>
                <div style={{
                    fontSize: 14,
                    fontWeight: 700,
                    color: 'var(--c-ink)',
                    display: '-webkit-box',
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: 'vertical',
                    overflow: 'hidden',
                    lineHeight: '1.35',
                    marginBottom: 10,
                }}>
                    {projectName}
                </div>
                <span className="zto-badge zto-badge-lime">
                    <span className="zto-pulse-dot lime" />
                    {projectStatus}
                </span>
            </div>

            {/* ── Nav ── */}
            <nav style={{ flex: 1, overflowY: 'auto', padding: '16px 12px' }}>
                {allItems.map(item => {
                    const href = `${base}${item.path}`;
                    const exactPath = href.split('#')[0];
                    const isActive = item.path === ''
                        ? pathname === base
                        : pathname.startsWith(exactPath) && exactPath !== base;

                    return (
                        <Link
                            key={href}
                            href={href}
                            className={`zto-nav-item ${isActive ? 'active' : ''}`}
                        >
                            <i className={`${item.icon} zto-nav-icon`} />
                            <span>{item.label}</span>
                        </Link>
                    );
                })}
            </nav>

            {/* ── Footer ── */}
            <div style={{
                padding: '12px',
                borderTop: '1px solid rgb(var(--c-ink-rgb) / 0.06)',
                flexShrink: 0,
            }}>
                <Link href="/projects" className="zto-nav-item" style={{ color: 'rgb(var(--c-ink-rgb) / 0.35)' }}>
                    <i className="fa-solid fa-arrow-left zto-nav-icon" />
                    <span>Exit to Projects</span>
                </Link>
                <Link href="/dashboard" className="zto-nav-item" style={{ color: 'rgb(var(--c-ink-rgb) / 0.25)', marginTop: 2 }}>
                    <i className="fa-solid fa-house-chimney zto-nav-icon" />
                    <span>Master Console</span>
                </Link>
            </div>
        </>
    );

    if (isHiddenScreen) return null;

    return (
        <>
            {/* ── Mobile Top Bar (only visible on mobile) ── */}
            <div
                className="zto-mobile-topbar"
                style={{
                    position: 'fixed',
                    top: 0, left: 0, right: 0,
                    height: 56,
                    background: 'var(--c-canvas)',
                    borderBottom: '1px solid rgb(var(--c-accent-rgb) / 0.25)',
                    zIndex: 100,
                    alignItems: 'center',
                    padding: '0 16px',
                    gap: 12,
                    display: 'none', // overridden by CSS on mobile
                }}
            >
                <button
                    onClick={() => setMobileOpen(true)}
                    style={{
                        background: 'rgb(var(--c-accent-rgb) / 0.1)',
                        border: '1px solid rgb(var(--c-accent-rgb) / 0.3)',
                        borderRadius: 10,
                        color: 'var(--c-accent-bright)',
                        width: 40, height: 40,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        cursor: 'pointer', flexShrink: 0, fontSize: 16,
                    }}
                    aria-label="Open menu"
                >
                    <i className="fa-solid fa-bars" />
                </button>
                <span style={{
                    fontSize: 15, fontWeight: 700, color: 'var(--c-ink)',
                    overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                    flex: 1,
                }}>
                    {projectName}
                </span>
                <span className="zto-badge zto-badge-lime" style={{ flexShrink: 0 }}>
                    <span className="zto-pulse-dot lime" style={{ width: 5, height: 5 }} />
                    {projectStatus}
                </span>
            </div>

            {/* ── Backdrop (only on mobile when open) ── */}
            <div
                className="zto-sidebar-backdrop"
                onClick={() => setMobileOpen(false)}
            />

            {/* ── Sidebar ── */}
            <aside className="zto-sidebar print:hidden">
                {navContent}
            </aside>
        </>
    );
}
