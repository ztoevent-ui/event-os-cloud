'use client';

import React, { useMemo, useState } from 'react';
import { QRCodeCanvas } from 'qrcode.react';

type Category =
    | 'All'
    | 'Oil & Gas / Industrial'
    | 'Gov & Expos'
    | 'Corporate & Events'
    | 'Event Coordination';

interface CaseStudy {
    id: string;
    title: string;
    client: string;
    category: Exclude<Category, 'All'>;
    location: string;
    tags: string[];
    photos: { src: string; caption: string }[];
}

const CATEGORIES: Category[] = [
    'All',
    'Oil & Gas / Industrial',
    'Gov & Expos',
    'Corporate & Events',
    'Event Coordination',
];

const KEY_METRICS = [
    { value: '5,000+', label: 'Pax Camp Capacity', icon: 'fa-solid fa-people-group' },
    { value: '100%', label: 'In-House Fleet & Gear', icon: 'fa-solid fa-truck-moving' },
    { value: 'HSE Ready', label: 'CIDB & NIOSH SESP', icon: 'fa-solid fa-shield-halved' },
    { value: 'All-In-One', label: 'Hardware + Tech', icon: 'fa-solid fa-microchip' },
];

const CAPABILITIES = [
    {
        title: 'Heavy Infrastructure',
        icon: 'fa-solid fa-warehouse',
        tags: ['Marquee Tents', 'Office Camps', 'Power & AC'],
    },
    {
        title: 'Gov & Expos',
        icon: 'fa-solid fa-landmark',
        tags: ['Octanorm Booths', 'Custom Fascia', 'VIP Protocol'],
    },
    {
        title: 'AV, LED & Event Tech',
        icon: 'fa-solid fa-tower-broadcast',
        tags: ['NovaStar LED', 'Live Broadcast', 'ZTOEvent OS'],
    },
    {
        title: 'Event Coordination',
        icon: 'fa-solid fa-clipboard-check',
        tags: ['Showcalling', 'Emcee & Crew', 'Run-of-Show'],
    },
];

const COMPLIANCE_BADGES = [
    { label: 'CIDB Green Card', icon: 'fa-solid fa-id-card-clip' },
    { label: 'NIOSH SESP Certified', icon: 'fa-solid fa-helmet-safety' },
    { label: 'ePerolehan / SEPRO / GEP SMART', icon: 'fa-solid fa-file-shield' },
    { label: 'Direct Warehouse & 7.5T Fleet', icon: 'fa-solid fa-truck-fast' },
];

const CLIENTS = [
    'PETRONAS',
    'Shell MDS',
    'Sarawak Energy',
    'JKR Sarawak',
    'Sakura Ferroalloys',
    'FAMA / LPNM',
    'RAHABCO',
    'Proton e.MAS',
];

const CASE_STUDIES: CaseStudy[] = [
    {
        id: 'sarawak-agrofest',
        title: 'Sarawak Agrofest',
        client: 'FAMA · Jabatan Perikanan · LPNM',
        category: 'Gov & Expos',
        location: 'Bintulu',
        tags: ['Air-Con Marquee', 'Shell Scheme', 'Custom Fascia'],
        photos: [
            { src: '/projects/sarawak-agrofest/lpnm-virtual-world.jpg', caption: 'LPNM Virtual World & Air-Con Marquee' },
            { src: '/projects/sarawak-agrofest/jabatan-perikanan-booth.jpg', caption: 'Jabatan Perikanan Booth' },
            { src: '/projects/sarawak-agrofest/fama-agro-madani.jpg', caption: 'FAMA / Agro Madani Pavilion' },
            { src: '/projects/sarawak-agrofest/mpob-mygro-booth.jpg', caption: 'MPOB & Mygro Booth' },
            { src: '/projects/sarawak-agrofest/salcra-saga-booths.jpg', caption: 'SALCRA & Saga Sinarmas Row' },
        ],
    },
    {
        id: 'petronas-bif-bcot',
        title: 'BIF & BCOT Turnaround Village',
        client: 'PETRONAS',
        category: 'Oil & Gas / Industrial',
        location: 'Bintulu',
        tags: ['5,000 Pax', '3-Month Camp', 'HSE Compliant'],
        photos: [
            { src: '/projects/bif-bcot/0AF92F02-527C-4C21-834E-6A9AFE52E1DE.JPG', caption: 'Turnaround Camp Structure' },
            { src: '/projects/bif-bcot/3DD2B4D8-055C-4418-B85B-12D860EA4547.JPG', caption: 'Temporary Office Camp' },
            { src: '/projects/bif-bcot/5C25E6FC-13F3-4D5E-8728-DEBB5F38D464.JPG', caption: 'Interior Fit-Out' },
            { src: '/projects/bif-bcot/620E535E-B75F-4DF6-9521-C692B7209B2E.JPG', caption: 'Site Mobilization' },
        ],
    },
    {
        id: 'shell-sakura',
        title: 'Sakura Ferroalloys Ceremony',
        client: 'Shell MDS & Sakura Ferroalloys',
        category: 'Oil & Gas / Industrial',
        location: 'Samalaju / Kidurong',
        tags: ['4-Bay Marquee', 'Staging', 'PTW Ready'],
        photos: [
            { src: '/projects/sakura-ferralloys/img_3949.jpg', caption: 'Ceremony Staging & Marquee' },
            { src: '/projects/sakura-ferralloys/img_3997.jpg', caption: 'VIP Seating Setup' },
            { src: '/projects/sakura-ferralloys/img_3998.jpg', caption: 'Stage & Canopy' },
            { src: '/projects/sakura-ferralloys/img_4003.jpg', caption: 'Site Technical Setup' },
        ],
    },
    {
        id: 'roadshow-launches',
        title: 'Isuzu Roadshow & MIDEA Launch',
        client: 'Isuzu · MIDEA Malaysia',
        category: 'Corporate & Events',
        location: 'Sarawak',
        tags: ['18-Outlet Launch', 'Roadshow', 'AV & LED'],
        photos: [
            { src: '/projects/isuzu-mega-roadshow/img_4258-2.jpg', caption: 'Isuzu Mega Roadshow' },
            { src: '/projects/isuzu-mega-roadshow/img_4263-2.jpg', caption: 'Display & Staging' },
            { src: '/projects/MIDEA 2025 18 Outlet Launching/Live 1.jpg', caption: 'MIDEA 18-Outlet Live' },
        ],
    },
    {
        id: 'traffic-game',
        title: 'Sarawak Traffic Games',
        client: 'Government & Schools',
        category: 'Gov & Expos',
        location: 'Bintulu',
        tags: ['Gov Event', 'Outdoor PA', 'Staging'],
        photos: [
            { src: '/projects/traffic-game/581811683_1388918333244676_7664203200529167992_n.jpg', caption: 'Outdoor Event Setup' },
            { src: '/projects/traffic-game/582473709_1375056061296695_5142125461435085132_n.jpg', caption: 'Event Logistics' },
        ],
    },
    {
        id: 'kemena-pacific-hospital',
        title: 'Kemena Pacific Hospital Launch',
        client: 'Kemena Pacific Hospital',
        category: 'Gov & Expos',
        location: 'Bintulu',
        tags: ['Official Launch', 'Stage & LED', 'VIP Protocol'],
        photos: [
            { src: '/projects/kemena-pacific-hospital-rename-ceremony/photos/img_01.jpg', caption: 'Rename Ceremony Setup' },
            { src: '/projects/kemena-pacific-hospital-rename-ceremony/photos/img_02.jpg', caption: 'Stage & VIP Seating' },
            { src: '/projects/kemena-pacific-hospital-rename-ceremony/photos/img_03.jpg', caption: 'Ceremony Production' },
            { src: '/projects/kemena-pacific-hospital-rename-ceremony/photos/img_04.jpg', caption: 'Signage & Logistics' },
        ],
    },
    {
        id: 'petronas-langkawi',
        title: 'PETRONAS Langkawi Showcase',
        client: 'PETRONAS',
        category: 'Corporate & Events',
        location: 'Langkawi',
        tags: ['Corporate Event', 'Lighting', 'Production'],
        photos: [
            { src: '/projects/petronas-langkawi/01-8.webp', caption: 'PETRONAS Showcase' },
            { src: '/projects/petronas-langkawi/02-10.webp', caption: 'Production Execution' },
            { src: '/projects/petronas-langkawi/08-5.webp', caption: 'Event Environment' },
            { src: '/projects/petronas-langkawi/10-6.webp', caption: 'On-Site Staging' },
        ],
    },
    {
        id: 'event-coordination',
        title: 'Wedding & Gala Coordination',
        client: 'Private Weddings · BBC Plantation',
        category: 'Event Coordination',
        location: 'Bintulu',
        tags: ['Showcalling', 'Emcee & Crew', 'On-Site Flow'],
        photos: [
            { src: '/projects/wedding-annual-dinner/0c234c78-dc3a-459b-aee1-7a5cceaf993a.JPG', caption: 'Bride, Groom & ZTO Coordination Team' },
            { src: '/projects/wedding-annual-dinner/emcee-crew.jpg', caption: 'ZTO Crew & Emcee On-Site' },
            { src: '/projects/wedding-annual-dinner/IMG_1482.JPG', caption: 'Happy Client & ZTO Crew' },
            { src: '/projects/wedding-annual-dinner/56d9fe89-c537-474b-9489-9de451a13f31.JPG', caption: 'BBC Plantation Annual Dinner Stage' },
            { src: '/projects/wedding-annual-dinner/3332616a-4290-4548-8521-5ad5f6360699.JPG', caption: 'Annual Dinner Entrance Arch' },
        ],
    },
    {
        id: 'clear-marquee-wedding',
        title: 'Transparent Marquee Wedding',
        client: 'Outdoor Wedding Production',
        category: 'Event Coordination',
        location: 'Bintulu',
        tags: ['Clear Marquee', 'Chandelier & LED', 'Full Production'],
        photos: [
            { src: '/projects/wedding-annual-dinner/tkwedding_p4-72.jpg', caption: 'Aerial View · Clear Marquee Setup' },
            { src: '/projects/wedding-annual-dinner/TKWedding_P4-75.JPG', caption: 'Floral Arch & Clear-Roof Aisle' },
            { src: '/projects/wedding-annual-dinner/a2e58c70-5f29-48f8-b8a6-ab80b7efd083.JPG', caption: 'Night Reception & Stage Production' },
        ],
    },
];

const ADVANTAGES = [
    {
        title: 'Own Warehouse & Fleet',
        sub: 'Lot 980, Bintulu · 7.5-ton lorries',
        icon: 'fa-solid fa-boxes-stacked',
    },
    {
        title: 'Plant-Ready Safety',
        sub: 'PTW · CIDB · NIOSH SESP',
        icon: 'fa-solid fa-shield-virus',
    },
    {
        title: 'One-Stop Partner',
        sub: 'Hardware + software in-house',
        icon: 'fa-solid fa-layer-group',
    },
];

const WHATSAPP_URL =
    'https://wa.me/60105029356?text=' +
    encodeURIComponent(
        'Hi ZTO Event, I viewed ztoevent.com/profile and would like to request a quotation.'
    );

export default function ProfileClient() {
    const [activeCategory, setActiveCategory] = useState<Category>('All');
    const [activePhotoIndex, setActivePhotoIndex] = useState<Record<string, number>>({});
    const [lightbox, setLightbox] = useState<{ src: string; caption: string; title: string } | null>(null);

    const visibleStudies = useMemo(
        () =>
            activeCategory === 'All'
                ? CASE_STUDIES
                : CASE_STUDIES.filter((cs) => cs.category === activeCategory),
        [activeCategory]
    );

    const handlePrint = () => {
        if (typeof window !== 'undefined') window.print();
    };

    return (
        <div className="profile-print-root min-h-screen bg-[#0B0F19] text-slate-100 font-sans selection:bg-amber-400 selection:text-slate-950 print:bg-white print:text-slate-900">
            <style jsx global>{`
                @media print {
                    @page {
                        size: A4 portrait;
                        margin: 10mm;
                    }
                    html,
                    body {
                        background: #ffffff !important;
                        color: #0f172a !important;
                        -webkit-print-color-adjust: exact !important;
                        print-color-adjust: exact !important;
                    }
                    .profile-print-root {
                        background: #ffffff !important;
                        color: #0f172a !important;
                    }
                    .print-card {
                        background: #f8fafc !important;
                        border: 1px solid #cbd5e1 !important;
                        color: #0f172a !important;
                        box-shadow: none !important;
                        break-inside: avoid !important;
                        page-break-inside: avoid !important;
                    }
                    .print-accent {
                        color: #b45309 !important;
                    }
                }
            `}</style>

            {/* Ambient glow (screen only) */}
            <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden print:hidden">
                <div className="absolute -top-40 left-1/2 h-[480px] w-[900px] -translate-x-1/2 rounded-full bg-amber-500/10 blur-[120px]" />
                <div
                    className="absolute inset-0 opacity-[0.035]"
                    style={{
                        backgroundImage:
                            'linear-gradient(to right, #94a3b8 1px, transparent 1px), linear-gradient(to bottom, #94a3b8 1px, transparent 1px)',
                        backgroundSize: '48px 48px',
                    }}
                />
            </div>

            {/* Minimal Sticky Header */}
            <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0B0F19]/85 backdrop-blur-xl print:hidden">
                <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-3 md:px-8">
                    <div className="flex items-center gap-2.5 min-w-0">
                        <img
                            src="/assets/zto-logo.jpg"
                            alt="Zero To One Event"
                            className="h-9 w-9 shrink-0 rounded-lg border border-amber-400/35 object-cover"
                        />
                        <span className="truncate text-sm font-black tracking-wide text-white uppercase">
                            Zero To One Event
                        </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                        <button
                            type="button"
                            onClick={handlePrint}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/10 transition cursor-pointer"
                        >
                            <i className="fa-solid fa-file-pdf text-amber-400" />
                            <span className="hidden sm:inline">PDF</span>
                        </button>
                        <a
                            href={WHATSAPP_URL}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-3.5 py-1.5 text-xs font-black text-slate-950 hover:bg-amber-300 transition"
                        >
                            <i className="fa-brands fa-whatsapp text-sm" />
                            <span>Quote</span>
                        </a>
                    </div>
                </div>
            </header>

            <main className="relative z-10 mx-auto max-w-7xl px-5 md:px-8 print:max-w-none print:px-0">
                {/* 1. HERO — Clean, Bold, Scannable */}
                <section className="pt-10 pb-8 md:pt-16 md:pb-12 print:pt-1 print:pb-5">
                    {/* Print Letterhead */}
                    <div className="hidden print:flex items-center justify-between border-b-2 border-slate-900 pb-3 mb-5">
                        <div className="flex items-center gap-3">
                            <img
                                src="/assets/zto-logo.jpg"
                                alt="Zero To One Event"
                                className="h-11 w-11 shrink-0 rounded-lg object-cover"
                            />
                            <div>
                                <p className="text-base font-black uppercase text-slate-900">Zero To One Event PLT</p>
                                <p className="text-[9px] font-semibold uppercase tracking-wider text-slate-600">
                                    GlobeOne Event Services Sdn Bhd · Bintulu, Sarawak
                                </p>
                            </div>
                        </div>
                        <span className="text-[10px] font-bold text-slate-600">ztoevent.com/profile</span>
                    </div>

                    <div className="max-w-3xl">
                        <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-amber-400 print-accent mb-3">
                            Bintulu · Sarawak
                        </p>
                        <h1 className="text-4xl sm:text-5xl md:text-6xl font-black tracking-tight text-white leading-[1.04] mb-4 print:text-slate-900 print:text-3xl print:mb-2">
                            One-Stop Event{' '}
                            <span className="text-amber-400 print-accent">Infrastructure.</span>
                        </h1>
                        <p className="text-base sm:text-lg font-medium text-slate-300 mb-6 print:text-slate-700 print:text-xs print:mb-4">
                            Industrial camps · Expos · AV &amp; LED · Event coordination.
                        </p>

                        <div className="flex flex-wrap gap-3 print:hidden">
                            <a
                                href={WHATSAPP_URL}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-6 py-3 text-sm font-black text-slate-950 hover:bg-amber-300 transition"
                            >
                                <i className="fa-brands fa-whatsapp text-base" />
                                Request Quotation
                            </a>
                            <button
                                type="button"
                                onClick={handlePrint}
                                className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-6 py-3 text-sm font-bold text-white hover:bg-white/10 transition cursor-pointer"
                            >
                                <i className="fa-solid fa-file-pdf text-amber-400" />
                                Download PDF
                            </button>
                        </div>
                    </div>

                    {/* 4 Big-Number Proof Cards */}
                    <div className="mt-8 grid grid-cols-2 lg:grid-cols-4 gap-3 print:mt-4 print:grid-cols-4 print:gap-2.5">
                        {KEY_METRICS.map((m) => (
                            <div
                                key={m.value}
                                className="print-card rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-4 backdrop-blur-md print:p-3"
                            >
                                <i className={`${m.icon} text-amber-400 text-base mb-2 print:text-amber-700`} />
                                <div className="text-2xl sm:text-3xl font-black text-white tracking-tight print:text-slate-900 print:text-lg">
                                    {m.value}
                                </div>
                                <div className="text-xs font-semibold text-slate-400 mt-0.5 print:text-slate-600 print:text-[10px]">
                                    {m.label}
                                </div>
                            </div>
                        ))}
                    </div>
                </section>

                {/* 2. PORTFOLIO FIRST — BIG REAL PHOTOS, ZERO FLUFF */}
                <section id="portfolio" className="py-8 border-t border-white/10 print:py-4 print:border-slate-200">
                    <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6 print:mb-3">
                        <h2 className="text-2xl sm:text-3xl font-black text-white print:text-slate-900 print:text-xl">
                            Selected Projects
                        </h2>

                        <div className="flex flex-wrap gap-2 print:hidden">
                            {CATEGORIES.map((cat) => {
                                const active = activeCategory === cat;
                                return (
                                    <button
                                        key={cat}
                                        type="button"
                                        onClick={() => setActiveCategory(cat)}
                                        className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                                            active
                                                ? 'bg-amber-400 text-slate-950'
                                                : 'border border-white/15 bg-white/5 text-slate-300 hover:bg-white/10'
                                        }`}
                                    >
                                        {cat}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5 print:grid-cols-2 print:gap-3">
                        {CASE_STUDIES.map((cs) => {
                            const isVisibleOnScreen = visibleStudies.some((v) => v.id === cs.id);
                            const currentIdx = activePhotoIndex[cs.id] ?? 0;
                            const currentPhoto = cs.photos[currentIdx] ?? cs.photos[0];

                            return (
                                <article
                                    key={cs.id}
                                    className={`${
                                        isVisibleOnScreen ? 'flex' : 'hidden print:flex'
                                    } print-card flex-col overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03] hover:border-amber-400/40 transition`}
                                >
                                    <div className="relative aspect-[16/10] w-full overflow-hidden bg-slate-900 print:aspect-[16/9]">
                                        <img
                                            src={currentPhoto.src}
                                            alt={currentPhoto.caption}
                                            onClick={() =>
                                                setLightbox({
                                                    src: currentPhoto.src,
                                                    caption: currentPhoto.caption,
                                                    title: cs.title,
                                                })
                                            }
                                            className="h-full w-full object-cover cursor-zoom-in transition duration-500 hover:scale-105 print:cursor-default"
                                        />
                                        <span className="absolute top-3 left-3 rounded-full bg-slate-950/75 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-amber-300 backdrop-blur-md print:bg-white/90 print:text-slate-900">
                                            {cs.category}
                                        </span>
                                    </div>

                                    {cs.photos.length > 1 && (
                                        <div className="flex gap-1.5 overflow-x-auto border-b border-white/10 bg-slate-950/40 px-3 py-2 print:hidden">
                                            {cs.photos.map((photo, idx) => (
                                                <button
                                                    key={photo.src}
                                                    type="button"
                                                    onClick={() =>
                                                        setActivePhotoIndex((prev) => ({
                                                            ...prev,
                                                            [cs.id]: idx,
                                                        }))
                                                    }
                                                    className={`h-11 w-14 shrink-0 overflow-hidden rounded border-2 transition cursor-pointer ${
                                                        idx === currentIdx
                                                            ? 'border-amber-400 opacity-100'
                                                            : 'border-transparent opacity-55 hover:opacity-100'
                                                    }`}
                                                >
                                                    <img
                                                        src={photo.src}
                                                        alt={photo.caption}
                                                        className="h-full w-full object-cover"
                                                    />
                                                </button>
                                            ))}
                                        </div>
                                    )}

                                    <div className="p-4 print:p-3">
                                        <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-amber-400 print-accent mb-1">
                                            <span className="truncate">{cs.client}</span>
                                            <span className="shrink-0 text-slate-400 print:text-slate-500">
                                                {cs.location}
                                            </span>
                                        </div>
                                        <h3 className="text-lg font-black text-white mb-2.5 print:text-slate-900 print:text-sm print:mb-1.5">
                                            {cs.title}
                                        </h3>
                                        <div className="flex flex-wrap gap-1.5">
                                            {cs.tags.map((tag) => (
                                                <span
                                                    key={tag}
                                                    className="rounded-md border border-white/10 bg-white/[0.06] px-2 py-0.5 text-[10px] font-bold text-slate-200 print:border-slate-300 print:bg-slate-100 print:text-slate-800"
                                                >
                                                    {tag}
                                                </span>
                                            ))}
                                        </div>
                                    </div>
                                </article>
                            );
                        })}
                    </div>
                </section>

                {/* 3. CORE CAPABILITIES — Compact 4-Column */}
                <section id="capabilities" className="py-8 border-t border-white/10 print:py-4 print:border-slate-200">
                    <h2 className="text-2xl sm:text-3xl font-black text-white mb-5 print:text-slate-900 print:text-xl print:mb-3">
                        Capabilities
                    </h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 print:grid-cols-4 print:gap-2.5">
                        {CAPABILITIES.map((cap) => (
                            <div
                                key={cap.title}
                                className="print-card rounded-2xl border border-white/10 bg-white/[0.03] p-4 print:p-3"
                            >
                                <i className={`${cap.icon} text-amber-400 text-lg mb-2.5 print:text-amber-700`} />
                                <h3 className="text-sm font-black text-white mb-2 print:text-slate-900 print:text-xs">
                                    {cap.title}
                                </h3>
                                <div className="flex flex-wrap gap-1.5">
                                    {cap.tags.map((t) => (
                                        <span
                                            key={t}
                                            className="rounded bg-white/[0.06] px-2 py-0.5 text-[10px] font-semibold text-slate-300 print:bg-slate-100 print:text-slate-700"
                                        >
                                            {t}
                                        </span>
                                    ))}
                                </div>
                            </div>
                        ))}
                    </div>
                </section>

                {/* 4. COMPLIANCE & CLIENTS — Tight Trust Bar */}
                <section id="compliance" className="py-8 border-t border-white/10 print:py-4 print:border-slate-200">
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 mb-5 print:grid-cols-4 print:gap-2 print:mb-3">
                        {COMPLIANCE_BADGES.map((b) => (
                            <div
                                key={b.label}
                                className="print-card flex items-center gap-2.5 rounded-xl border border-emerald-400/25 bg-emerald-500/[0.06] px-3.5 py-2.5 print:border-emerald-700/30 print:bg-emerald-50"
                            >
                                <i className={`${b.icon} text-emerald-400 text-sm shrink-0 print:text-emerald-700`} />
                                <span className="text-xs font-bold text-slate-100 print:text-slate-900 print:text-[10px]">
                                    {b.label}
                                </span>
                            </div>
                        ))}
                    </div>

                    <div className="print-card grid grid-cols-2 sm:grid-cols-4 gap-2.5 rounded-2xl border border-white/10 bg-white/[0.02] p-4 print:grid-cols-4 print:gap-2 print:p-3">
                        {CLIENTS.map((client) => (
                            <div
                                key={client}
                                className="flex items-center justify-center rounded-lg border border-white/10 bg-[#0B0F19]/60 px-2 py-2.5 text-center text-xs font-extrabold text-slate-200 print:bg-white print:border-slate-300 print:text-slate-900 print:text-[10px]"
                            >
                                {client}
                            </div>
                        ))}
                    </div>
                </section>

                {/* 5. WHY ZTO — 3 One-Liners */}
                <section id="advantage" className="py-8 border-t border-white/10 print:py-4 print:border-slate-200">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 print:grid-cols-3 print:gap-2.5">
                        {ADVANTAGES.map((adv) => (
                            <div
                                key={adv.title}
                                className="print-card flex items-center gap-3.5 rounded-2xl border border-white/10 bg-white/[0.03] p-4 print:p-3"
                            >
                                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-400/30 bg-amber-400/10 text-amber-400 print:border-amber-700/30 print:bg-amber-50 print:text-amber-700">
                                    <i className={adv.icon} />
                                </div>
                                <div>
                                    <h3 className="text-sm font-black text-white print:text-slate-900 print:text-xs">
                                        {adv.title}
                                    </h3>
                                    <p className="text-xs text-slate-400 print:text-slate-600 print:text-[10px]">
                                        {adv.sub}
                                    </p>
                                </div>
                            </div>
                        ))}
                    </div>
                </section>

                {/* 6. CONTACT & QR FOOTER */}
                <footer
                    id="contact"
                    className="print-card mt-4 mb-10 rounded-3xl border border-amber-400/25 bg-gradient-to-br from-slate-900 via-[#0F172A] to-slate-950 p-6 sm:p-8 print:mt-3 print:mb-0 print:p-4 print:rounded-2xl"
                >
                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
                        <div className="space-y-2.5">
                            <div>
                                <h2 className="text-xl sm:text-2xl font-black text-white print:text-slate-900 print:text-lg">
                                    Zero To One Event PLT
                                </h2>
                                <p className="text-xs font-semibold text-slate-400 print:text-slate-600">
                                    GlobeOne Event Services Sdn Bhd
                                </p>
                            </div>
                            <div className="space-y-1 text-xs sm:text-sm text-slate-300 print:text-slate-700 print:text-[11px]">
                                <p>
                                    <i className="fa-solid fa-location-dot text-amber-400 mr-2 print:text-amber-700" />
                                    Lot 980, Jalan Kuala Segan, Bintulu, Sarawak
                                </p>
                                <p>
                                    <i className="fa-solid fa-phone text-amber-400 mr-2 print:text-amber-700" />
                                    +60 10-502 9356
                                </p>
                                <p>
                                    <i className="fa-solid fa-envelope text-amber-400 mr-2 print:text-amber-700" />
                                    z.t.o.event@gmail.com
                                </p>
                            </div>
                            <div className="flex flex-wrap gap-2.5 pt-2 print:hidden">
                                <a
                                    href={WHATSAPP_URL}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-xs font-black text-slate-950 hover:bg-emerald-400 transition"
                                >
                                    <i className="fa-brands fa-whatsapp text-sm" />
                                    +60 10-502 9356
                                </a>
                                <button
                                    type="button"
                                    onClick={handlePrint}
                                    className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-5 py-2.5 text-xs font-bold text-white hover:bg-white/10 transition cursor-pointer"
                                >
                                    <i className="fa-solid fa-print text-amber-400" />
                                    Save A4 PDF
                                </button>
                            </div>
                        </div>

                        <div className="flex flex-col items-center rounded-2xl bg-white p-3 text-center shrink-0 print:border print:border-slate-300">
                            <QRCodeCanvas
                                value="https://ztoevent.com/profile"
                                size={108}
                                level="M"
                                includeMargin={false}
                            />
                            <p className="mt-1.5 text-[9px] font-black uppercase tracking-wider text-slate-900">
                                ztoevent.com/profile
                            </p>
                        </div>
                    </div>
                </footer>
            </main>

            {/* Lightbox Modal */}
            {lightbox && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 backdrop-blur-sm print:hidden"
                    onClick={() => setLightbox(null)}
                >
                    <div
                        className="relative max-w-5xl w-full overflow-hidden rounded-2xl border border-white/15 bg-slate-950 shadow-2xl"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <button
                            type="button"
                            onClick={() => setLightbox(null)}
                            aria-label="Close lightbox"
                            className="absolute top-3 right-3 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-slate-950/80 text-white hover:bg-amber-400 hover:text-slate-950 transition cursor-pointer"
                        >
                            <i className="fa-solid fa-xmark" />
                        </button>
                        <img
                            src={lightbox.src}
                            alt={lightbox.caption}
                            className="max-h-[82vh] w-full object-contain bg-black"
                        />
                        <div className="border-t border-white/10 px-5 py-2.5">
                            <p className="text-xs font-bold text-amber-400">{lightbox.title}</p>
                            <p className="text-xs text-slate-300">{lightbox.caption}</p>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
