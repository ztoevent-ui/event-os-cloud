'use client';

import React, { useMemo, useState } from 'react';
import { QRCodeCanvas } from 'qrcode.react';

type Category =
    | 'All'
    | 'Oil & Gas / Industrial'
    | 'Gov & Expos'
    | 'Corporate & Broadcast'
    | 'Sports & Tech';

interface CaseStudy {
    id: string;
    title: string;
    client: string;
    category: Exclude<Category, 'All'>;
    location: string;
    summary: string;
    tags: string[];
    photos: { src: string; caption: string }[];
}

const CATEGORIES: Category[] = [
    'All',
    'Oil & Gas / Industrial',
    'Gov & Expos',
    'Corporate & Broadcast',
    'Sports & Tech',
];

const KEY_METRICS = [
    {
        value: '5,000+ Pax',
        label: 'Largest Turnaround Camp Capacity',
        sub: 'PETRONAS BIF & BCOT',
        icon: 'fa-solid fa-people-group',
    },
    {
        value: '100% In-House',
        label: 'Owned Event Infrastructure',
        sub: 'Marquee Tents, LED Walls, Logistics & 7.5-Ton Fleet',
        icon: 'fa-solid fa-truck-moving',
    },
    {
        value: 'HSE Certified',
        label: 'Strict Plant-Ready Compliance',
        sub: 'CIDB Green Card & NIOSH SESP Compliant',
        icon: 'fa-solid fa-shield-halved',
    },
    {
        value: 'Proprietary Tech',
        label: 'In-House Event Software',
        sub: 'Powered by ZTOEvent OS & ZTO Arena',
        icon: 'fa-solid fa-microchip',
    },
];

const CAPABILITIES = [
    {
        num: '01',
        title: 'Heavy Event & Industrial Infrastructure',
        desc: 'Air-conditioned Marquee tents, Octanorm shell-scheme exhibition booths, temporary office camps, staging, power distribution & industrial cooling.',
        icon: 'fa-solid fa-warehouse',
        bullets: ['Clear-span Marquee & Arabian tents', 'Turnaround & site office camps', 'Power distribution & HVAC ducting'],
    },
    {
        num: '02',
        title: 'Government Expos & Corporate Launches',
        desc: 'Full-scale trade fairs (e.g., Sarawak Agrofest), groundbreaking ceremonies, key handovers, and VIP protocol management.',
        icon: 'fa-solid fa-landmark',
        bullets: ['Octanorm booths & custom fascia', 'Expo carpeting & tri-color draping', 'End-to-end VIP protocol staging'],
    },
    {
        num: '03',
        title: 'AV, LED & Satellite Live Broadcast',
        desc: 'Fine-pitch & outdoor LED video walls (NovaStar), multi-cam switching, and dual-Starlink bonded live streaming for remote Sarawak sites.',
        icon: 'fa-solid fa-tower-broadcast',
        bullets: ['NovaStar fine-pitch & outdoor LED', 'Line-array PA & intelligent lighting', 'Dual-Starlink remote live feeds'],
    },
    {
        num: '04',
        title: 'Proprietary Event Tech (ZTOEvent OS & ZTO Arena)',
        desc: 'Custom QR check-in, live lucky draw wheels, real-time sports scoring & brackets, and stage teleprompters engineered in-house.',
        icon: 'fa-solid fa-code',
        bullets: ['QR registration & live lucky draw', 'Real-time tournament scoring & brackets', 'Stage teleprompters & show control'],
    },
];

const COMPLIANCE_BADGES = [
    { label: 'CIDB Registered (Green Card)', icon: 'fa-solid fa-id-card-clip' },
    { label: 'NIOSH SESP Certified', icon: 'fa-solid fa-helmet-safety' },
    { label: 'ePerolehan / SEPRO / GEP SMART Vendor', icon: 'fa-solid fa-file-shield' },
    { label: 'Zero To One Event PLT & GlobeOne Event Services Sdn Bhd', icon: 'fa-solid fa-building-shield' },
];

const CLIENTS = [
    'PETRONAS (BIF / BCOT)',
    'Shell MDS',
    'Sarawak Energy (SEB)',
    'JKR Sarawak',
    'Sakura Ferroalloys',
    'FAMA / Jabatan Perikanan / LPNM',
    'RAHABCO',
    'Proton e.MAS',
];

const CASE_STUDIES: CaseStudy[] = [
    {
        id: 'sarawak-agrofest',
        title: 'Sarawak Agrofest Exhibition & Trade Fair',
        client: 'FAMA / Jabatan Perikanan / LPNM / MPOB / SALCRA',
        category: 'Gov & Expos',
        location: 'Bintulu, Sarawak',
        summary:
            'Air-conditioned Marquee tent complete with Sarawak tri-color scalloping, Octanorm shell-scheme booths for Jabatan Perikanan, FAMA / Agro Madani, MPOB / Mygro, SALCRA, and the LPNM Virtual World zone.',
        tags: ['Air-Con Marquee', 'Shell Scheme Booths', 'Custom Fascia', 'Expo Flooring'],
        photos: [
            { src: '/projects/sarawak-agrofest/lpnm-virtual-world.jpg', caption: 'Air-Con Marquee, Tri-Color Draping & LPNM Virtual World' },
            { src: '/projects/sarawak-agrofest/jabatan-perikanan-booth.jpg', caption: 'Jabatan Perikanan Custom Fascia Booth' },
            { src: '/projects/sarawak-agrofest/fama-agro-madani.jpg', caption: 'FAMA / Jualan Agro Madani Pavilion' },
            { src: '/projects/sarawak-agrofest/mpob-mygro-booth.jpg', caption: 'MPOB & Mygro Trading Shell-Scheme Booth' },
            { src: '/projects/sarawak-agrofest/salcra-saga-booths.jpg', caption: 'SALCRA Jaya & Saga Sinarmas Expo Row' },
        ],
    },
    {
        id: 'petronas-bif-bcot',
        title: 'PETRONAS BIF & BCOT Turnaround Village',
        client: 'PETRONAS (BIF / BCOT)',
        category: 'Oil & Gas / Industrial',
        location: 'Bintulu Integrated Facility',
        summary:
            '3-month temporary office camp and turnaround village supporting up to 5,000 personnel under strict Oil & Gas HSE, PTW, and continuous power & cooling requirements.',
        tags: ['5,000 Pax', 'Turnaround Camp', 'HSE Compliant', '3-Month Deployment'],
        photos: [
            { src: '/projects/bif-bcot/0AF92F02-527C-4C21-834E-6A9AFE52E1DE.JPG', caption: 'Turnaround Mega-Camp Structure' },
            { src: '/projects/bif-bcot/3DD2B4D8-055C-4418-B85B-12D860EA4547.JPG', caption: 'Temporary Office Infrastructure' },
            { src: '/projects/bif-bcot/5C25E6FC-13F3-4D5E-8728-DEBB5F38D464.JPG', caption: 'Site Camp Interior Fit-Out' },
            { src: '/projects/bif-bcot/620E535E-B75F-4DF6-9521-C692B7209B2E.JPG', caption: 'Industrial Facility Mobilization' },
        ],
    },
    {
        id: 'shell-sakura',
        title: 'Shell MDS & Sakura Ferroalloys',
        client: 'Shell MDS & Sakura Ferroalloys',
        category: 'Oil & Gas / Industrial',
        location: 'Samalaju / Kidurong, Bintulu',
        summary:
            '4-bay clear-span Marquee tents, ceremonial staging, audio-visual integration, and official groundbreaking ceremony production tailored for heavy industrial plants.',
        tags: ['4-Bay Marquee', 'Staging', 'Groundbreaking Ceremony', 'PTW Ready'],
        photos: [
            { src: '/projects/sakura-ferralloys/img_3949.jpg', caption: 'Industrial Ceremony Staging & Marquee' },
            { src: '/projects/sakura-ferralloys/img_3997.jpg', caption: 'Groundbreaking Setup & VIP Seating' },
            { src: '/projects/sakura-ferralloys/img_4003.jpg', caption: 'Site Technical Production' },
        ],
    },
    {
        id: 'seb-smart-farming',
        title: 'Sarawak Energy (SEB) Smart Farming Launch',
        client: 'Sarawak Energy (SEB)',
        category: 'Corporate & Broadcast',
        location: 'SMK Bakun & SMK Belaga, Sarawak',
        summary:
            'Bidirectional remote live stream connecting SMK Bakun & SMK Belaga via dual Starlink satellite kits, multi-cam switching, and synchronized LED stage backdrops.',
        tags: ['Dual Starlink', 'Bidirectional Stream', 'Multi-Cam Switching', 'Remote Site'],
        photos: [
            { src: '/project_av_setup.png', caption: 'Multi-Cam Switching & Live Broadcast Desk' },
            { src: '/project_led_concert.png', caption: 'Synchronized LED Stage Visuals' },
        ],
    },
    {
        id: 'rahabco-pickleball',
        title: 'RAHABCO 30th Anniversary & Bintulu Pickleball Championships',
        client: 'RAHABCO / Regional Sports Committees',
        category: 'Sports & Tech',
        location: 'Bintulu, Sarawak',
        summary:
            'Custom ZTOEvent OS lucky draw wheels, QR check-in portals, and ZTO Arena real-time court scoring, digital brackets, and live tournament graphics driven directly to LED walls.',
        tags: ['ZTOEvent OS', 'ZTO Arena', 'Live Scoring', 'LED Graphics'],
        photos: [
            { src: '/project_pickleball_open.png', caption: 'Bintulu Pickleball Open Powered by ZTO Arena' },
            { src: '/project_samalaju_championship.png', caption: 'Live Court Scoring & Tournament Broadcast' },
            { src: '/project_arena_tech.png', caption: 'Real-Time Digital Brackets & Control' },
        ],
    },
    {
        id: 'roadshow-launches',
        title: 'Isuzu Mega Roadshow & MIDEA 18-Outlet Launch',
        client: 'Isuzu / MIDEA Malaysia',
        category: 'Corporate & Broadcast',
        location: 'Sarawak Statewide',
        summary:
            'High-impact retail activation and multi-outlet synchronized launch production featuring modular lighting, LED display towers, PA systems, and live broadcast feeds.',
        tags: ['Multi-Outlet Launch', 'Roadshow Infra', 'LED Display', 'Live Production'],
        photos: [
            { src: '/projects/isuzu-mega-roadshow/img_4258-2.jpg', caption: 'Isuzu Mega Roadshow Activation' },
            { src: '/projects/isuzu-mega-roadshow/img_4263-2.jpg', caption: 'Vehicle Display & Staging' },
            { src: '/projects/MIDEA 2025 18 Outlet Launching/Live 1.jpg', caption: 'MIDEA 18-Outlet Live Launch Broadcast' },
        ],
    },
    {
        id: 'traffic-game',
        title: 'Traffic Game & Public Awareness Programme',
        client: 'Government Agencies & Schools',
        category: 'Gov & Expos',
        location: 'Taman Lalu Lintas, Bintulu',
        summary:
            'Outdoor public event infrastructure, crowd-flow staging, sound reinforcement, and ceremonial logistics supporting government and community education initiatives.',
        tags: ['Gov Programme', 'Public Event', 'Outdoor PA', 'Logistics'],
        photos: [
            { src: '/projects/traffic-game/581811683_1388918333244676_7664203200529167992_n.jpg', caption: 'Outdoor Public Event Setup' },
            { src: '/projects/traffic-game/582473709_1375056061296695_5142125461435085132_n.jpg', caption: 'Government Outreach Logistics' },
        ],
    },
    {
        id: 'corporate-galas',
        title: 'Corporate Galas & Executive Dinners',
        client: 'PETRONAS Langkawi / Energy & Corporate Clients',
        category: 'Corporate & Broadcast',
        location: 'Bintulu & Nationwide',
        summary:
            'Full-production gala dinners and award ceremonies combining precision lighting, wide-format LED stages, show calling, and seamless entertainment cues.',
        tags: ['Gala Production', 'Stage Lighting', 'Show Calling', 'VIP Protocol'],
        photos: [
            { src: '/project_corporate_gala.png', caption: 'Executive Gala Stage & Lighting' },
            { src: '/projects/petronas-langkawi/01-8.webp', caption: 'PETRONAS Event Showcase' },
            { src: '/projects/petronas-langkawi/02-10.webp', caption: 'Corporate Production Execution' },
        ],
    },
];

const ADVANTAGES = [
    {
        title: 'Direct Asset Ownership',
        desc: 'No middleman markups; our own warehouse (Lot 980, Jalan Kuala Segan, Bintulu) and 7.5-ton lorry fleet ensure on-time mobilization across Sarawak.',
        icon: 'fa-solid fa-boxes-stacked',
    },
    {
        title: 'Industrial-Grade Safety',
        desc: 'Full PTW, CIDB Green Card, and NIOSH SESP readiness tailored for strict Oil & Gas plant, port, and refinery environments.',
        icon: 'fa-solid fa-shield-virus',
    },
    {
        title: 'Hardware + Software Under One Roof',
        desc: 'The only Bintulu event partner that builds its own live scoring, QR ticketing, lucky draw, and interactive screen software in-house.',
        icon: 'fa-solid fa-layer-group',
    },
];

const WHATSAPP_URL =
    'https://wa.me/601110515155?text=' +
    encodeURIComponent(
        'Hello Zero To One Event (ZTO), I reviewed your Corporate Company Profile (ztoevent.com/profile) and would like to request a quotation.'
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
            {/* Print Stylesheet — Crisp A4 White Executive Tender PDF */}
            <style jsx global>{`
                @media print {
                    @page {
                        size: A4 portrait;
                        margin: 12mm;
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
                    .print-section {
                        break-inside: auto;
                    }
                    .print-page-break {
                        page-break-before: always;
                        break-before: page;
                    }
                    .print-muted {
                        color: #475569 !important;
                    }
                    .print-accent {
                        color: #b45309 !important;
                    }
                }
            `}</style>

            {/* Ambient Industrial Glow (screen only) */}
            <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden print:hidden">
                <div className="absolute -top-40 left-1/2 h-[520px] w-[960px] -translate-x-1/2 rounded-full bg-amber-500/10 blur-[120px]" />
                <div className="absolute top-[38%] -left-48 h-[420px] w-[420px] rounded-full bg-sky-600/10 blur-[120px]" />
                <div
                    className="absolute inset-0 opacity-[0.04]"
                    style={{
                        backgroundImage:
                            'linear-gradient(to right, #94a3b8 1px, transparent 1px), linear-gradient(to bottom, #94a3b8 1px, transparent 1px)',
                        backgroundSize: '48px 48px',
                    }}
                />
            </div>

            {/* Sticky Top Action Bar (hidden when printed) */}
            <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0B0F19]/85 backdrop-blur-xl print:hidden">
                <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-3.5 md:px-8">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-amber-400/40 bg-amber-400/10 text-amber-400 font-black tracking-tighter text-sm">
                            ZTO
                        </div>
                        <div className="min-w-0">
                            <p className="truncate text-sm font-black tracking-wide text-white uppercase">
                                Zero To One Event
                            </p>
                            <p className="truncate text-[10px] font-semibold tracking-[0.18em] text-slate-400 uppercase">
                                Corporate Profile
                            </p>
                        </div>
                    </div>

                    <nav className="hidden lg:flex items-center gap-6 text-xs font-semibold text-slate-300">
                        <a href="#capabilities" className="hover:text-amber-400 transition">Capabilities</a>
                        <a href="#compliance" className="hover:text-amber-400 transition">Compliance</a>
                        <a href="#portfolio" className="hover:text-amber-400 transition">Portfolio</a>
                        <a href="#advantage" className="hover:text-amber-400 transition">Why ZTO</a>
                        <a href="#contact" className="hover:text-amber-400 transition">Contact</a>
                    </nav>

                    <div className="flex items-center gap-2 shrink-0">
                        <button
                            type="button"
                            onClick={handlePrint}
                            className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-bold text-white hover:bg-white/10 transition cursor-pointer"
                        >
                            <i className="fa-solid fa-file-pdf text-amber-400" />
                            <span className="hidden sm:inline">Download PDF</span>
                        </button>
                        <a
                            href={WHATSAPP_URL}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-2 rounded-lg bg-amber-400 px-3.5 py-2 text-xs font-black text-slate-950 hover:bg-amber-300 transition"
                        >
                            <i className="fa-brands fa-whatsapp text-sm" />
                            <span className="hidden sm:inline">Quotation</span>
                        </a>
                    </div>
                </div>
            </header>

            <main className="relative z-10 mx-auto max-w-7xl px-5 md:px-8 print:max-w-none print:px-0">
                {/* ═══════════════════════════════════════════════════════
                    1. HERO SECTION
                ═══════════════════════════════════════════════════════ */}
                <section className="pt-12 pb-12 md:pt-20 md:pb-16 print:pt-2 print:pb-6">
                    {/* Print-only executive letterhead */}
                    <div className="hidden print:flex items-center justify-between border-b-2 border-slate-900 pb-4 mb-6">
                        <div className="flex items-center gap-3">
                            <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-slate-900 text-amber-400 font-black text-base">
                                ZTO
                            </div>
                            <div>
                                <p className="text-lg font-black uppercase tracking-tight text-slate-900">
                                    Zero To One Event PLT
                                </p>
                                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-600">
                                    GlobeOne Event Services Sdn Bhd · Lot 980, Jalan Kuala Segan, Bintulu, Sarawak
                                </p>
                            </div>
                        </div>
                        <div className="text-right text-[10px] font-semibold text-slate-600">
                            <p className="font-black text-slate-900 uppercase tracking-wider">Official Company Profile</p>
                            <p>ztoevent.com/profile</p>
                        </div>
                    </div>

                    <div className="max-w-4xl">
                        <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/30 bg-amber-400/10 px-4 py-1.5 text-[11px] font-bold tracking-[0.16em] text-amber-300 uppercase mb-6 print:border-amber-700/40 print:bg-amber-50 print:text-amber-800 print:mb-3">
                            <span className="h-1.5 w-1.5 rounded-full bg-amber-400 print:bg-amber-700" />
                            Bintulu, Sarawak · Est. in Heavy Event Infrastructure &amp; Tech
                        </div>

                        <h1 className="text-4xl sm:text-5xl md:text-6xl font-black tracking-tight text-white leading-[1.06] mb-5 print:text-slate-900 print:text-4xl print:mb-3">
                            From Industrial Mega-Camps to{' '}
                            <span className="bg-gradient-to-r from-amber-300 via-amber-400 to-orange-400 bg-clip-text text-transparent print:text-amber-700 print:bg-none">
                                Smart Digital Events.
                            </span>
                        </h1>

                        <p className="text-base sm:text-lg text-slate-300 leading-relaxed max-w-2xl mb-8 print:text-slate-700 print:text-sm print:mb-5">
                            Full-turnkey event infrastructure, government expo engineering, live broadcast production, and proprietary event software across Sarawak.
                        </p>

                        <div className="flex flex-wrap items-center gap-3 print:hidden">
                            <button
                                type="button"
                                onClick={handlePrint}
                                className="inline-flex items-center gap-2.5 rounded-xl bg-white px-6 py-3.5 text-sm font-black text-slate-950 shadow-lg hover:bg-slate-100 transition cursor-pointer"
                            >
                                <i className="fa-solid fa-file-arrow-down text-amber-600" />
                                Download PDF Profile
                            </button>
                            <a
                                href={WHATSAPP_URL}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-2.5 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-6 py-3.5 text-sm font-bold text-emerald-300 hover:bg-emerald-500/25 transition"
                            >
                                <i className="fa-brands fa-whatsapp text-base" />
                                Request Quotation (WhatsApp)
                            </a>
                        </div>
                    </div>

                    {/* Key Metrics Bar (4 Glass Cards) */}
                    <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 print:mt-6 print:grid-cols-4 print:gap-3">
                        {KEY_METRICS.map((m) => (
                            <div
                                key={m.value}
                                className="print-card rounded-2xl border border-white/10 bg-white/[0.04] p-5 backdrop-blur-md hover:border-amber-400/40 transition print:p-3.5"
                            >
                                <div className="flex items-center justify-between mb-3 print:mb-2">
                                    <i className={`${m.icon} text-amber-400 text-lg print:text-amber-700`} />
                                    <span className="h-1.5 w-1.5 rounded-full bg-amber-400/70 print:hidden" />
                                </div>
                                <div className="text-2xl md:text-[26px] font-black tracking-tight text-white print:text-slate-900 print:text-lg">
                                    {m.value}
                                </div>
                                <div className="mt-1 text-xs font-bold text-slate-200 print:text-slate-800">
                                    {m.label}
                                </div>
                                <div className="mt-0.5 text-[11px] text-slate-400 print:text-slate-600 print:text-[10px]">
                                    {m.sub}
                                </div>
                            </div>
                        ))}
                    </div>
                </section>

                {/* ═══════════════════════════════════════════════════════
                    2. CORE CAPABILITIES (4 PILLARS)
                ═══════════════════════════════════════════════════════ */}
                <section id="capabilities" className="print-section py-12 border-t border-white/10 print:py-5 print:border-slate-200">
                    <div className="mb-8 print:mb-4">
                        <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-amber-400 print-accent mb-2">
                            Core Capabilities
                        </p>
                        <h2 className="text-2xl sm:text-3xl font-black text-white print:text-slate-900 print:text-2xl">
                            Four Integrated Pillars of Execution
                        </h2>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5 print:grid-cols-2 print:gap-3">
                        {CAPABILITIES.map((cap) => (
                            <div
                                key={cap.num}
                                className="print-card group rounded-2xl border border-white/10 bg-white/[0.03] p-6 backdrop-blur-md hover:border-amber-400/40 transition print:p-4"
                            >
                                <div className="flex items-start justify-between gap-4 mb-4 print:mb-2">
                                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-amber-400/30 bg-amber-400/10 text-amber-400 text-xl print:h-9 print:w-9 print:text-base print:border-amber-700/30 print:bg-amber-50 print:text-amber-700">
                                        <i className={cap.icon} />
                                    </div>
                                    <span className="font-mono text-xs font-bold text-slate-500 print:text-slate-400">
                                        /{cap.num}
                                    </span>
                                </div>
                                <h3 className="text-lg font-black text-white mb-2 print:text-slate-900 print:text-sm print:mb-1">
                                    {cap.title}
                                </h3>
                                <p className="text-sm text-slate-300 leading-relaxed mb-4 print:text-slate-700 print:text-xs print:mb-2">
                                    {cap.desc}
                                </p>
                                <ul className="space-y-1.5 print:space-y-1">
                                    {cap.bullets.map((b) => (
                                        <li key={b} className="flex items-center gap-2 text-xs text-slate-400 print:text-slate-600 print:text-[11px]">
                                            <i className="fa-solid fa-check text-amber-400 text-[10px] print:text-amber-700" />
                                            <span>{b}</span>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        ))}
                    </div>
                </section>

                {/* ═══════════════════════════════════════════════════════
                    3. COMPLIANCE, CREDENTIALS & CLIENT TRUST WALL
                ═══════════════════════════════════════════════════════ */}
                <section id="compliance" className="print-section py-12 border-t border-white/10 print:py-5 print:border-slate-200">
                    <div className="mb-8 print:mb-4">
                        <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-amber-400 print-accent mb-2">
                            Compliance &amp; Credentials
                        </p>
                        <h2 className="text-2xl sm:text-3xl font-black text-white print:text-slate-900 print:text-2xl">
                            Procurement-Ready &amp; Trusted Across Sarawak
                        </h2>
                    </div>

                    {/* Compliance Badges */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-8 print:grid-cols-2 print:gap-2.5 print:mb-5">
                        {COMPLIANCE_BADGES.map((badge) => (
                            <div
                                key={badge.label}
                                className="print-card flex items-center gap-3 rounded-xl border border-emerald-400/25 bg-emerald-500/[0.06] px-4 py-3.5 print:border-emerald-700/30 print:bg-emerald-50 print:px-3 print:py-2.5"
                            >
                                <i className={`${badge.icon} text-emerald-400 text-base shrink-0 print:text-emerald-700`} />
                                <span className="text-xs font-bold text-slate-100 leading-snug print:text-slate-900 print:text-[11px]">
                                    {badge.label}
                                </span>
                            </div>
                        ))}
                    </div>

                    {/* Client & Partner Strip */}
                    <div className="print-card rounded-2xl border border-white/10 bg-white/[0.025] p-6 print:p-4">
                        <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-slate-400 mb-4 print:text-slate-600 print:mb-3">
                            Selected Clients, Agencies &amp; Partners
                        </p>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 print:grid-cols-4 print:gap-2">
                            {CLIENTS.map((client) => (
                                <div
                                    key={client}
                                    className="flex items-center justify-center rounded-xl border border-white/10 bg-[#0B0F19]/60 px-3 py-3 text-center text-xs font-extrabold tracking-wide text-slate-200 print:bg-white print:border-slate-300 print:text-slate-900 print:py-2 print:text-[10px]"
                                >
                                    {client}
                                </div>
                            ))}
                        </div>
                    </div>
                </section>

                {/* ═══════════════════════════════════════════════════════
                    4. INTERACTIVE PORTFOLIO & CASE STUDIES
                ═══════════════════════════════════════════════════════ */}
                <section id="portfolio" className="print-page-break print-section py-12 border-t border-white/10 print:py-4 print:border-none">
                    <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8 print:mb-4">
                        <div>
                            <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-amber-400 print-accent mb-2">
                                Track Record &amp; Case Studies
                            </p>
                            <h2 className="text-2xl sm:text-3xl font-black text-white print:text-slate-900 print:text-2xl">
                                Delivered Projects Across Sarawak
                            </h2>
                        </div>

                        {/* Interactive Category Filter Tabs (hidden in print) */}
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
                                                ? 'bg-amber-400 text-slate-950 shadow-md shadow-amber-500/20'
                                                : 'border border-white/15 bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white'
                                        }`}
                                    >
                                        {cat}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {/* Screen grid respects filter; Print always renders ALL case studies */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 print:grid-cols-2 print:gap-4">
                        {CASE_STUDIES.map((cs) => {
                            const isVisibleOnScreen = visibleStudies.some((v) => v.id === cs.id);
                            const currentIdx = activePhotoIndex[cs.id] ?? 0;
                            const currentPhoto = cs.photos[currentIdx] ?? cs.photos[0];

                            return (
                                <article
                                    key={cs.id}
                                    className={`${
                                        isVisibleOnScreen ? 'flex' : 'hidden print:flex'
                                    } print-card flex-col overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03] backdrop-blur-md hover:border-amber-400/40 transition`}
                                >
                                    {/* Main Image */}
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
                                            className="h-full w-full object-cover cursor-zoom-in transition duration-500 hover:scale-105 print:cursor-default print:hover:scale-100"
                                        />
                                        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0B0F19]/80 via-transparent to-transparent print:hidden" />
                                        <span className="absolute top-3 left-3 rounded-full border border-white/20 bg-slate-950/75 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-amber-300 backdrop-blur-md print:bg-white/90 print:text-slate-900 print:border-slate-300">
                                            {cs.category}
                                        </span>
                                        <span className="absolute bottom-2.5 left-3 right-3 truncate text-[11px] font-medium text-slate-200 print:hidden">
                                            {currentPhoto.caption}
                                        </span>
                                    </div>

                                    {/* Interactive Multi-Photo Thumbnails (screen only) */}
                                    {cs.photos.length > 1 && (
                                        <div className="flex gap-2 overflow-x-auto border-b border-white/10 bg-slate-950/40 px-4 py-2.5 print:hidden">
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
                                                    className={`relative h-12 w-16 shrink-0 overflow-hidden rounded-md border-2 transition cursor-pointer ${
                                                        idx === currentIdx
                                                            ? 'border-amber-400 opacity-100'
                                                            : 'border-transparent opacity-60 hover:opacity-100'
                                                    }`}
                                                    title={photo.caption}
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

                                    {/* Content */}
                                    <div className="flex flex-1 flex-col p-5 print:p-3.5">
                                        <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-amber-400 print-accent mb-1.5">
                                            <span className="truncate">{cs.client}</span>
                                            <span className="shrink-0 text-slate-400 print:text-slate-500">
                                                <i className="fa-solid fa-location-dot mr-1" />
                                                {cs.location}
                                            </span>
                                        </div>
                                        <h3 className="text-lg font-black text-white leading-snug mb-2 print:text-slate-900 print:text-sm print:mb-1">
                                            {cs.title}
                                        </h3>
                                        <p className="text-xs sm:text-sm text-slate-300 leading-relaxed mb-4 flex-1 print:text-slate-700 print:text-[11px] print:mb-2.5">
                                            {cs.summary}
                                        </p>
                                        <div className="flex flex-wrap gap-1.5">
                                            {cs.tags.map((tag) => (
                                                <span
                                                    key={tag}
                                                    className="rounded-md border border-white/10 bg-white/[0.06] px-2.5 py-1 text-[10px] font-bold text-slate-200 print:border-slate-300 print:bg-slate-100 print:text-slate-800 print:px-2 print:py-0.5"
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

                {/* ═══════════════════════════════════════════════════════
                    5. THE ZTO ADVANTAGE
                ═══════════════════════════════════════════════════════ */}
                <section id="advantage" className="print-section py-12 border-t border-white/10 print:py-5 print:border-slate-200">
                    <div className="mb-8 print:mb-4">
                        <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-amber-400 print-accent mb-2">
                            The ZTO Advantage
                        </p>
                        <h2 className="text-2xl sm:text-3xl font-black text-white print:text-slate-900 print:text-2xl">
                            Why Corporate &amp; Government Teams Choose Us
                        </h2>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-5 print:grid-cols-3 print:gap-3">
                        {ADVANTAGES.map((adv) => (
                            <div
                                key={adv.title}
                                className="print-card rounded-2xl border border-white/10 bg-gradient-to-b from-white/[0.05] to-white/[0.01] p-6 print:p-4"
                            >
                                <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl border border-amber-400/30 bg-amber-400/10 text-amber-400 text-lg print:h-8 print:w-8 print:text-sm print:border-amber-700/30 print:bg-amber-50 print:text-amber-700 print:mb-2">
                                    <i className={adv.icon} />
                                </div>
                                <h3 className="text-base font-black text-white mb-2 print:text-slate-900 print:text-xs print:mb-1">
                                    {adv.title}
                                </h3>
                                <p className="text-sm text-slate-300 leading-relaxed print:text-slate-700 print:text-[11px]">
                                    {adv.desc}
                                </p>
                            </div>
                        ))}
                    </div>
                </section>

                {/* ═══════════════════════════════════════════════════════
                    6. CONTACT & FOOTER CTA
                ═══════════════════════════════════════════════════════ */}
                <footer id="contact" className="print-card mt-6 mb-12 rounded-3xl border border-amber-400/25 bg-gradient-to-br from-slate-900 via-[#0F172A] to-slate-950 p-7 sm:p-10 print:mt-4 print:mb-0 print:p-5 print:rounded-2xl">
                    <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-8">
                        <div className="space-y-4 max-w-xl">
                            <div>
                                <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-amber-400 print-accent mb-1.5">
                                    Ready to Mobilize
                                </p>
                                <h2 className="text-2xl sm:text-3xl font-black text-white print:text-slate-900 print:text-xl">
                                    Zero To One Event PLT
                                </h2>
                                <p className="text-sm font-semibold text-slate-300 print:text-slate-700 print:text-xs">
                                    GlobeOne Event Services Sdn Bhd
                                </p>
                            </div>

                            <div className="space-y-2 text-sm text-slate-300 print:text-slate-700 print:text-xs">
                                <p className="flex items-start gap-2.5">
                                    <i className="fa-solid fa-location-dot text-amber-400 mt-1 shrink-0 print:text-amber-700" />
                                    <span>Lot 980, Jalan Kuala Segan, Bintulu, Sarawak, Malaysia</span>
                                </p>
                                <p className="flex items-center gap-2.5">
                                    <i className="fa-solid fa-envelope text-amber-400 shrink-0 print:text-amber-700" />
                                    <a href="mailto:z.t.o.event@gmail.com" className="hover:text-amber-300 transition">
                                        z.t.o.event@gmail.com
                                    </a>
                                </p>
                                <p className="flex items-center gap-2.5">
                                    <i className="fa-solid fa-globe text-amber-400 shrink-0 print:text-amber-700" />
                                    <a href="https://ztoevent.com" className="hover:text-amber-300 transition">
                                        https://ztoevent.com
                                    </a>
                                </p>
                            </div>

                            <div className="flex flex-wrap gap-3 pt-1 print:hidden">
                                <a
                                    href={WHATSAPP_URL}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-black text-slate-950 hover:bg-emerald-400 transition"
                                >
                                    <i className="fa-brands fa-whatsapp text-base" />
                                    WhatsApp +60 11-1051 5155
                                </a>
                                <button
                                    type="button"
                                    onClick={handlePrint}
                                    className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-5 py-3 text-sm font-bold text-white hover:bg-white/10 transition cursor-pointer"
                                >
                                    <i className="fa-solid fa-print text-amber-400" />
                                    Print / Save A4 PDF
                                </button>
                            </div>
                        </div>

                        {/* QR Code linking back to /profile (ideal for printed tender PDFs) */}
                        <div className="flex flex-col items-center rounded-2xl border border-white/15 bg-white p-4 text-center shadow-xl shrink-0 print:border-slate-300 print:shadow-none">
                            <QRCodeCanvas
                                value="https://ztoevent.com/profile"
                                size={132}
                                level="M"
                                includeMargin={false}
                            />
                            <p className="mt-2.5 text-[10px] font-black uppercase tracking-wider text-slate-900">
                                Scan Digital Profile
                            </p>
                            <p className="text-[10px] font-mono text-slate-600">
                                ztoevent.com/profile
                            </p>
                        </div>
                    </div>

                    <div className="mt-8 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-4 text-[11px] text-slate-400 print:border-slate-300 print:text-slate-600 print:mt-4 print:pt-3">
                        <span>© {new Date().getFullYear()} Zero To One Event PLT &amp; GlobeOne Event Services Sdn Bhd</span>
                        <span>Bintulu · Samalaju · Miri · Sibu · Kuching</span>
                    </div>
                </footer>
            </main>

            {/* Fullscreen Lightbox Modal (screen only) */}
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
                            className="max-h-[80vh] w-full object-contain bg-black"
                        />
                        <div className="border-t border-white/10 px-5 py-3">
                            <p className="text-xs font-bold text-amber-400">{lightbox.title}</p>
                            <p className="text-sm text-slate-200">{lightbox.caption}</p>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
