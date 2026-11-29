'use client';

import React, { use, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabaseClient';
import {
    LuckyDrawConfig,
    LuckyDrawEntryStatus,
    extractBgUrl,
    fetchLuckyDrawConfig,
    fetchLuckyDrawEntries,
    submitPublicQrCheckIn,
} from '@/lib/luckyDraw';

type CheckInResultState = {
    outcome: 'approved' | 'pending' | 'duplicate_pending' | 'device_locked';
    enteredName: string;
    matchedMasterName?: string | null;
    existingStatus?: LuckyDrawEntryStatus;
};

type SavedDeviceRecord = {
    entry_id?: string;
    name: string;
    outcome: CheckInResultState['outcome'];
};

function getOrCreateDeviceId(): string {
    if (typeof window === 'undefined') return '';
    try {
        let uid = localStorage.getItem('ld_device_uid');
        if (!uid) {
            uid = typeof crypto !== 'undefined' && crypto.randomUUID
                ? crypto.randomUUID()
                : `dev_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
            localStorage.setItem('ld_device_uid', uid);
        }
        return uid;
    } catch {
        return '';
    }
}

export default function PublicLuckyDrawCheckInPage({ params }: { params: Promise<{ scope: string }> }) {
    const { scope } = use(params);
    const decodedScope = decodeURIComponent(scope || 'home');
    const isHome = decodedScope === 'home';

    const [loading, setLoading] = useState(true);
    const [projectInfo, setProjectInfo] = useState<{ name?: string; venue?: string | null; start_date?: string | null } | null>(null);
    const [config, setConfig] = useState<LuckyDrawConfig | null>(null);
    const [deviceId, setDeviceId] = useState('');
    const [fullName, setFullName] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [result, setResult] = useState<CheckInResultState | null>(null);
    const [posterMeta, setPosterMeta] = useState<{ url: string; ratio: number; isPortrait: boolean } | null>(null);

    useEffect(() => {
        const bgUrl = extractBgUrl(config?.bg_image);
        if (!bgUrl) {
            setPosterMeta(null);
            return;
        }
        let cancelled = false;
        const img = new Image();
        img.onload = () => {
            if (cancelled) return;
            const w = img.naturalWidth || 1;
            const h = img.naturalHeight || 1;
            setPosterMeta({
                url: bgUrl,
                ratio: w / h,
                isPortrait: h > w * 1.05,
            });
        };
        img.onerror = () => {
            if (!cancelled) setPosterMeta(null);
        };
        img.src = bgUrl;
        return () => {
            cancelled = true;
        };
    }, [config?.bg_image]);

    useEffect(() => {
        let cancelled = false;
        const devId = getOrCreateDeviceId();
        setDeviceId(devId);

        const load = async () => {
            try {
                let pName = isHome ? 'ZTO Lucky Draw' : undefined;
                if (!isHome) {
                    const { data: prj } = await supabase
                        .from('projects')
                        .select('name, venue, start_date')
                        .eq('id', decodedScope)
                        .maybeSingle();
                    if (!cancelled && prj) {
                        setProjectInfo(prj);
                        pName = prj.name;
                    }
                }
                const [cfg, entries] = await Promise.all([
                    fetchLuckyDrawConfig(decodedScope, pName),
                    fetchLuckyDrawEntries(decodedScope),
                ]);

                if (cancelled) return;
                setConfig(cfg);

                // If device lock rule is active, check whether this browser/device already submitted!
                if (cfg.rule_prevent_duplicate_qr) {
                    let saved: SavedDeviceRecord | null = null;
                    try {
                        const rawSaved = localStorage.getItem(`ld_qr_lock_${decodedScope}`);
                        if (rawSaved) saved = JSON.parse(rawSaved) as SavedDeviceRecord;
                    } catch {
                        saved = null;
                    }

                    const activeEntries = entries.filter((e) => e.status === 'approved' || e.status === 'pending');
                    const matchedEntry =
                        activeEntries.find((e) => devId && e.device_id === devId) ||
                        (saved?.entry_id ? activeEntries.find((e) => e.id === saved?.entry_id) : undefined);

                    if (matchedEntry) {
                        setResult({
                            outcome: 'device_locked',
                            enteredName: matchedEntry.name,
                            matchedMasterName: matchedEntry.matched_master_name,
                            existingStatus: matchedEntry.status,
                        });
                    } else if (saved) {
                        // Organizer deleted/reset entries -> unlock this device cleanly
                        try {
                            localStorage.removeItem(`ld_qr_lock_${decodedScope}`);
                        } catch {
                            // ignore
                        }
                    }
                }
            } catch (e) {
                console.error('Load check-in error:', e);
            } finally {
                if (!cancelled) setLoading(false);
            }
        };
        load();
        return () => {
            cancelled = true;
        };
    }, [decodedScope, isHome]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (result) return;
        const trimmed = fullName.replace(/\s+/g, ' ').trim();
        if (!trimmed) {
            setErrorMsg('Please enter your full name.');
            return;
        }
        setErrorMsg(null);
        setSubmitting(true);
        try {
            const devId = deviceId || getOrCreateDeviceId();
            const res = await submitPublicQrCheckIn(decodedScope, trimmed, devId);
            const finalResult: CheckInResultState = {
                outcome: res.outcome,
                enteredName: res.entry?.name || trimmed,
                matchedMasterName: res.matchedMasterName,
                existingStatus: res.existingStatus,
            };
            setResult(finalResult);
            setFullName('');

            if (config?.rule_prevent_duplicate_qr !== false) {
                try {
                    const lockRec: SavedDeviceRecord = {
                        entry_id: res.entry?.id,
                        name: finalResult.enteredName,
                        outcome: res.outcome,
                    };
                    localStorage.setItem(`ld_qr_lock_${decodedScope}`, JSON.stringify(lockRec));
                } catch {
                    // ignore storage errors
                }
            }
        } catch (err: any) {
            setErrorMsg(err?.message || 'Submission failed. Please try again.');
        } finally {
            setSubmitting(false);
        }
    };

    if (loading) {
        return (
            <div className="min-h-screen bg-gradient-to-b from-emerald-950 via-emerald-900 to-teal-950 flex items-center justify-center text-amber-200 p-6">
                <div className="text-center space-y-3">
                    <i className="fa-solid fa-circle-notch fa-spin text-3xl text-amber-400" />
                    <p className="text-xs font-bold uppercase tracking-widest">Loading Event Check-In...</p>
                </div>
            </div>
        );
    }

    const displayTitle = config?.title || projectInfo?.name || 'Lucky Draw Check-In';
    const allowRepeatOnDevice = config?.rule_prevent_duplicate_qr === false;
    const isPortraitPoster = Boolean(posterMeta?.isPortrait && posterMeta.url);
    const hasCustomBgUrl = Boolean(posterMeta?.url);

    return (
        <div
            className="min-h-[100dvh] relative overflow-x-hidden flex flex-col items-center justify-center p-4 sm:p-6 font-sans"
            style={
                !hasCustomBgUrl
                    ? {
                          background:
                              config?.bg_image ||
                              'linear-gradient(180deg, #022c22 0%, #064e3b 50%, #042f2e 100%)',
                      }
                    : undefined
            }
        >
            {/* Adaptive Background Layer:
                - Mobile Portrait (< md) with portrait poster: crisp full-height top-anchored poster framing card
                - Tablet/Desktop (>= md) or Landscape poster: blurred ambient edgeless stage backdrop */}
            {hasCustomBgUrl && posterMeta?.url && (
                <>
                    <div
                        className={`fixed inset-0 pointer-events-none z-0 overflow-hidden ${
                            isPortraitPoster ? 'hidden md:block' : 'block'
                        }`}
                    >
                        <img
                            src={posterMeta.url}
                            alt=""
                            aria-hidden="true"
                            className={`w-full h-full object-cover ${
                                isPortraitPoster
                                    ? 'blur-3xl scale-110 brightness-90 saturate-125'
                                    : 'brightness-75'
                            }`}
                        />
                        <div className="absolute inset-0 bg-slate-950/35" />
                    </div>

                    {isPortraitPoster && (
                        <div className="md:hidden fixed inset-0 pointer-events-none z-0 overflow-hidden bg-sky-100">
                            <img
                                src={posterMeta.url}
                                alt=""
                                aria-hidden="true"
                                className="w-full h-full object-cover object-top"
                            />
                            <div className="absolute inset-0 bg-gradient-to-b from-transparent via-slate-900/10 to-emerald-950/35" />
                        </div>
                    )}
                </>
            )}

            {/* Main Foreground Container */}
            <div
                className={`relative z-10 w-full flex flex-col items-center justify-center ${
                    isPortraitPoster
                        ? 'max-w-4xl md:flex-row md:gap-8 lg:gap-12 pt-[25svh] md:pt-0 pb-4 md:pb-0'
                        : 'max-w-md'
                }`}
            >
                {/* Framed Uncropped Portrait Poster for Tablet / Desktop */}
                {isPortraitPoster && posterMeta?.url && (
                    <div className="hidden md:flex flex-shrink-0 items-center justify-center">
                        <div
                            className="h-[78vh] max-h-[680px] rounded-[24px] overflow-hidden shadow-[0_24px_65px_rgba(6,38,48,0.45)] ring-4 ring-white/90 bg-white"
                            style={{ aspectRatio: String(posterMeta.ratio || 723 / 1024) }}
                        >
                            <img
                                src={posterMeta.url}
                                alt={displayTitle}
                                className="w-full h-full object-contain bg-white"
                            />
                        </div>
                    </div>
                )}

                {/* Check-In Form / Status Card */}
                <div
                    className={`w-full max-w-[380px] sm:max-w-md rounded-3xl overflow-hidden transition-all ${
                        isPortraitPoster
                            ? 'bg-white/93 backdrop-blur-md shadow-[0_22px_60px_rgba(6,38,48,0.42)] border-2 border-white/95'
                            : 'bg-white/95 backdrop-blur-md shadow-[0_25px_70px_rgba(0,0,0,0.45)] border-2 border-amber-300/80'
                    }`}
                >
                    {/* Header Banner */}
                    <div
                        className={`text-center relative ${
                            isPortraitPoster
                                ? 'bg-gradient-to-r from-teal-700 via-cyan-700 to-blue-900 px-5 py-4 border-b border-cyan-200/40'
                                : 'bg-emerald-950 px-6 py-7 border-b border-amber-300/40'
                        }`}
                    >
                        <div
                            className={`inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-[0.2em] px-3 py-1 rounded-full ${
                                isPortraitPoster
                                    ? 'bg-white/15 border border-white/30 text-amber-200 mb-2'
                                    : 'bg-amber-400/15 border border-amber-300/40 text-amber-300 mb-3'
                            }`}
                        >
                            <i className="fa-solid fa-crown" />
                            Lucky Draw Check-In
                        </div>
                        <h1
                            className={`font-black text-white leading-snug ${
                                isPortraitPoster ? 'text-lg sm:text-2xl' : 'text-2xl'
                            }`}
                        >
                            {displayTitle}
                        </h1>
                        {projectInfo?.venue && (
                            <p
                                className={`text-[11px] sm:text-xs font-medium mt-1 ${
                                    isPortraitPoster ? 'text-cyan-100/90' : 'text-emerald-200/80'
                                }`}
                            >
                                <i className="fa-solid fa-location-dot text-amber-300 mr-1.5" />
                                {projectInfo.venue}
                            </p>
                        )}
                    </div>

                    {/* Body */}
                    <div className={isPortraitPoster ? 'p-4 sm:p-6' : 'p-6 sm:p-7'}>
                        {!result ? (
                            <form onSubmit={handleSubmit} className={isPortraitPoster ? 'space-y-3.5 sm:space-y-4' : 'space-y-5'}>
                                <div
                                    className={`rounded-2xl text-xs leading-relaxed border ${
                                        isPortraitPoster
                                            ? 'bg-cyan-50/90 border-cyan-200 p-3 text-slate-800'
                                            : 'bg-emerald-50 border-emerald-200 p-3.5 text-emerald-900'
                                    }`}
                                >
                                    {config?.rule_filter_master_list ? (
                                        <>
                                            <span
                                                className={`font-black block mb-0.5 ${
                                                    isPortraitPoster ? 'text-teal-900' : 'text-emerald-950'
                                                }`}
                                            >
                                                Registered Guest Verification Enabled
                                            </span>
                                            Please key in your <strong>Full Name</strong> exactly as registered. Only one submission per phone is permitted.
                                        </>
                                    ) : (
                                        <>
                                            <span
                                                className={`font-black block mb-0.5 ${
                                                    isPortraitPoster ? 'text-teal-900' : 'text-emerald-950'
                                                }`}
                                            >
                                                Event Lucky Draw Check-In
                                            </span>
                                            Key in your <strong>Full Name</strong> below to join the Lucky Draw Wheel! One submission per device.
                                        </>
                                    )}
                                </div>

                                <div>
                                    <label className="block text-xs font-black uppercase tracking-wider text-gray-700 mb-1.5">
                                        Full Name <span className="text-rose-600">*</span>
                                    </label>
                                    <input
                                        type="text"
                                        required
                                        autoFocus
                                        autoComplete="name"
                                        value={fullName}
                                        onChange={(e) => setFullName(e.target.value)}
                                        placeholder="e.g. Afi Agham"
                                        className={`w-full px-4 py-3 text-base font-bold text-gray-900 bg-white border-2 border-gray-200 rounded-xl outline-none transition ${
                                            isPortraitPoster
                                                ? 'focus:border-teal-600 focus:ring-2 focus:ring-cyan-200'
                                                : 'focus:border-emerald-700 focus:ring-2 focus:ring-emerald-200'
                                        }`}
                                    />
                                </div>

                                {errorMsg && (
                                    <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold px-3.5 py-2.5 rounded-xl">
                                        {errorMsg}
                                    </div>
                                )}

                                <button
                                    type="submit"
                                    disabled={submitting}
                                    className={`w-full disabled:opacity-60 text-base font-black py-3.5 rounded-xl shadow-lg border-b-4 transition flex items-center justify-center gap-2 ${
                                        isPortraitPoster
                                            ? 'bg-gradient-to-r from-teal-600 via-cyan-700 to-blue-900 hover:from-teal-500 hover:to-blue-800 text-amber-200 border-blue-950'
                                            : 'bg-gradient-to-r from-emerald-900 via-emerald-800 to-teal-900 hover:from-emerald-800 hover:to-teal-800 text-amber-200 border-emerald-950'
                                    }`}
                                >
                                    {submitting ? (
                                        <>
                                            <i className="fa-solid fa-circle-notch fa-spin" /> Submitting...
                                        </>
                                    ) : (
                                        <>
                                            <i className="fa-solid fa-paper-plane" /> Enter Lucky Draw
                                        </>
                                    )}
                                </button>
                            </form>
                        ) : (
                            <div className="text-center space-y-4 py-1.5">
                                {result.outcome === 'approved' && (
                                    <>
                                        <div className="w-14 h-14 mx-auto rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center text-2xl shadow-inner">
                                            <i className="fa-solid fa-circle-check" />
                                        </div>
                                        <div>
                                            <span className="inline-block bg-emerald-100 text-emerald-900 text-[10px] font-black uppercase tracking-widest px-3 py-1 rounded-full mb-2">
                                                Verified &amp; Active
                                            </span>
                                            <h2 className="text-xl font-black text-gray-900">
                                                {result.matchedMasterName || result.enteredName}
                                            </h2>
                                            <p className="text-sm text-gray-600 mt-1.5">
                                                You have been verified and added straight to the official <strong>Lucky Draw Wheel</strong>!
                                            </p>
                                        </div>
                                    </>
                                )}

                                {result.outcome === 'pending' && (
                                    <>
                                        <div className="w-14 h-14 mx-auto rounded-full bg-amber-100 text-amber-600 flex items-center justify-center text-2xl shadow-inner">
                                            <i className="fa-solid fa-clock" />
                                        </div>
                                        <div>
                                            <span className="inline-block bg-amber-100 text-amber-900 text-[10px] font-black uppercase tracking-widest px-3 py-1 rounded-full mb-2">
                                                Pending Approval
                                            </span>
                                            <h2 className="text-xl font-black text-gray-900">{result.enteredName}</h2>
                                            <p className="text-sm text-gray-600 mt-1.5">
                                                Your name was not directly matched on the pre-registered guest list and is awaiting <strong>Organiser Approval</strong> before entering the wheel.
                                            </p>
                                        </div>
                                    </>
                                )}

                                {result.outcome === 'duplicate_pending' && (
                                    <>
                                        <div className="w-14 h-14 mx-auto rounded-full bg-rose-100 text-rose-600 flex items-center justify-center text-2xl shadow-inner">
                                            <i className="fa-solid fa-triangle-exclamation" />
                                        </div>
                                        <div>
                                            <span className="inline-block bg-rose-100 text-rose-900 text-[10px] font-black uppercase tracking-widest px-3 py-1 rounded-full mb-2">
                                                Duplicate Name — Sent to Filter
                                            </span>
                                            <h2 className="text-xl font-black text-gray-900">{result.enteredName}</h2>
                                            <p className="text-sm text-gray-600 mt-1.5">
                                                A guest with this exact name is already registered. Your entry has been held for <strong>Organiser Verification</strong>.
                                            </p>
                                        </div>
                                    </>
                                )}

                                {result.outcome === 'device_locked' && (
                                    <>
                                        <div className="w-14 h-14 mx-auto rounded-full bg-sky-100 text-sky-700 flex items-center justify-center text-2xl shadow-inner">
                                            <i className="fa-solid fa-user-lock" />
                                        </div>
                                        <div>
                                            <span className="inline-block bg-sky-100 text-sky-900 text-[10px] font-black uppercase tracking-widest px-3 py-1 rounded-full mb-2">
                                                Already Registered On This Device
                                            </span>
                                            <h2 className="text-xl font-black text-gray-900">
                                                {result.matchedMasterName || result.enteredName}
                                            </h2>
                                            <p className="text-sm text-gray-600 mt-1.5">
                                                {result.existingStatus === 'pending'
                                                    ? 'Your submission is currently in the organiser review queue.'
                                                    : 'Your name is already on the official Lucky Draw Wheel. Good luck!'}
                                            </p>
                                        </div>
                                    </>
                                )}

                                {allowRepeatOnDevice ? (
                                    <button
                                        type="button"
                                        onClick={() => setResult(null)}
                                        className="w-full bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-black py-3 rounded-xl transition"
                                    >
                                        Register Another Guest
                                    </button>
                                ) : (
                                    <div className="bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-[11px] font-semibold text-gray-500 flex items-center justify-center gap-2">
                                        <i className={`fa-solid fa-shield-halved ${isPortraitPoster ? 'text-teal-700' : 'text-emerald-700'}`} />
                                        One submission per device. Watch the main screen for the draw!
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
