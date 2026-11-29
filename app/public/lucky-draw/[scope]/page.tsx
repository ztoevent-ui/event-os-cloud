'use client';

import React, { use, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabaseClient';
import {
    LuckyDrawConfig,
    LuckyDrawEntryStatus,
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

    return (
        <div className="min-h-screen bg-gradient-to-b from-emerald-950 via-emerald-900 to-teal-950 flex flex-col items-center justify-center p-4 sm:p-6 font-sans">
            <div className="w-full max-w-md bg-white/95 backdrop-blur-md rounded-3xl shadow-[0_25px_70px_rgba(0,0,0,0.45)] border-2 border-amber-300/80 overflow-hidden">
                {/* Header Banner */}
                <div className="bg-emerald-950 text-center px-6 py-7 border-b border-amber-300/40 relative">
                    <div className="inline-flex items-center gap-1.5 bg-amber-400/15 border border-amber-300/40 text-amber-300 text-[10px] font-black uppercase tracking-[0.22em] px-3 py-1 rounded-full mb-3">
                        <i className="fa-solid fa-crown" />
                        Lucky Draw Check-In
                    </div>
                    <h1 className="text-2xl font-black text-white leading-snug">{displayTitle}</h1>
                    {projectInfo?.venue && (
                        <p className="text-xs text-emerald-200/80 font-medium mt-1.5">
                            <i className="fa-solid fa-location-dot text-amber-400 mr-1.5" />
                            {projectInfo.venue}
                        </p>
                    )}
                </div>

                {/* Body */}
                <div className="p-6 sm:p-7">
                    {!result ? (
                        <form onSubmit={handleSubmit} className="space-y-5">
                            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3.5 text-xs text-emerald-900 leading-relaxed">
                                {config?.rule_filter_master_list ? (
                                    <>
                                        <span className="font-black text-emerald-950 block mb-0.5">
                                            Registered Guest Verification Enabled
                                        </span>
                                        Please key in your <strong>Full Name</strong> exactly as registered. Only one submission per phone is permitted.
                                    </>
                                ) : (
                                    <>
                                        <span className="font-black text-emerald-950 block mb-0.5">
                                            Event Lucky Draw Check-In
                                        </span>
                                        Key in your <strong>Full Name</strong> below to join the Lucky Draw Wheel! One submission per device.
                                    </>
                                )}
                            </div>

                            <div>
                                <label className="block text-xs font-black uppercase tracking-wider text-gray-700 mb-2">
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
                                    className="w-full px-4 py-3.5 text-base font-bold text-gray-900 bg-white border-2 border-gray-200 rounded-xl outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-200 transition"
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
                                className="w-full bg-gradient-to-r from-emerald-900 via-emerald-800 to-teal-900 hover:from-emerald-800 hover:to-teal-800 disabled:opacity-60 text-amber-200 text-base font-black py-3.5 rounded-xl shadow-lg border-b-4 border-emerald-950 transition flex items-center justify-center gap-2"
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
                        <div className="text-center space-y-5 py-2">
                            {result.outcome === 'approved' && (
                                <>
                                    <div className="w-16 h-16 mx-auto rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center text-3xl shadow-inner">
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
                                    <div className="w-16 h-16 mx-auto rounded-full bg-amber-100 text-amber-600 flex items-center justify-center text-3xl shadow-inner">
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
                                    <div className="w-16 h-16 mx-auto rounded-full bg-rose-100 text-rose-600 flex items-center justify-center text-3xl shadow-inner">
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
                                    <div className="w-16 h-16 mx-auto rounded-full bg-sky-100 text-sky-700 flex items-center justify-center text-3xl shadow-inner">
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
                                    <i className="fa-solid fa-shield-halved text-emerald-700" />
                                    One submission per device. Watch the main screen for the draw!
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
