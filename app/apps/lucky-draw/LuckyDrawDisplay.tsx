'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import { supabase } from '@/lib/supabaseClient';
import {
    EMERALD_VELVET_BG,
    LuckyDrawConfig,
    LuckyDrawEntry,
    LuckyDrawLiveSignal,
    LuckyDrawScope,
    defaultLuckyDrawConfig,
    extractBgUrl,
    fetchLuckyDrawConfig,
    fetchLuckyDrawEntries,
    fetchLuckyDrawLiveSignal,
    playWheelCelebrationChime,
    playWheelLockChime,
    playWheelPegTick,
    renderLuckyDrawWheelCanvas,
} from '@/lib/luckyDraw';

type LuckyDrawDisplayProps = {
    scope: LuckyDrawScope;
    projectName?: string;
};

export default function LuckyDrawDisplay({ scope, projectName }: LuckyDrawDisplayProps) {
    const [config, setConfig] = useState<LuckyDrawConfig>(() => defaultLuckyDrawConfig(scope, projectName));
    const [entries, setEntries] = useState<LuckyDrawEntry[]>([]);
    const [loading, setLoading] = useState(true);

    // Runtime spin & reveal state
    const [overridePoolNames, setOverridePoolNames] = useState<string[] | null>(null);
    const [isSpinning, setIsSpinning] = useState(false);
    const [pointerBounce, setPointerBounce] = useState(false);
    const [highlightedSliceIdx, setHighlightedSliceIdx] = useState<number | null>(null);
    const [winnerModalOpen, setWinnerModalOpen] = useState(false);
    const [winnerNames, setWinnerNames] = useState<string[]>([]);
    const [winnerRoundName, setWinnerRoundName] = useState('');

    // Hover-only subtle AV utilities (hidden automatically during clean projection)
    const [controlsVisible, setControlsVisible] = useState(false);
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [isMuted, setIsMuted] = useState(false);
    const [posterMeta, setPosterMeta] = useState<{ url: string; ratio: number; isPortrait: boolean } | null>(null);

    const wheelCanvasRef = useRef<HTMLCanvasElement>(null);
    const wheelContainerRef = useRef<HTMLDivElement>(null);
    const winSoundRef = useRef<HTMLAudioElement>(null);
    const audioCtxRef = useRef<AudioContext | null>(null);
    const spinRafRef = useRef<number | null>(null);
    const spinFinishTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const revealTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const hideChromeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const rotationRef = useRef<number>(0);
    const activeSpinIdRef = useRef<string | null>(null);
    const activeSpinExpectedEndRef = useRef<number>(0);
    const dismissedSpinIdsRef = useRef<Set<string>>(new Set());
    const lastIdleAtRef = useRef<number>(0);
    const isSpinningRef = useRef(false);
    const isMutedRef = useRef(isMuted);
    const wheelNamesRef = useRef<string[]>([]);
    const handleLiveSignalRef = useRef<(signal: LuckyDrawLiveSignal | null) => void>(() => { });
    const loadStaticDataRef = useRef<() => void>(() => { });

    useEffect(() => {
        isMutedRef.current = isMuted;
    }, [isMuted]);

    useEffect(() => {
        isSpinningRef.current = isSpinning;
    }, [isSpinning]);

    const ensureAudioContext = useCallback(() => {
        if (typeof window === 'undefined') return null;
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (!AudioCtx) return null;
        if (!audioCtxRef.current) {
            audioCtxRef.current = new AudioCtx();
        }
        if (audioCtxRef.current.state === 'suspended') {
            audioCtxRef.current.resume().catch(() => { });
        }
        return audioCtxRef.current;
    }, []);

    const wheelNames = useMemo(() => {
        if (overridePoolNames && overridePoolNames.length > 0) return overridePoolNames;
        return entries
            .filter((e) => {
                if (e.status !== 'approved') return false;
                if (config.rule_remove_winner && e.won_prize) return false;
                return true;
            })
            .map((e) => e.name);
    }, [overridePoolNames, entries, config.rule_remove_winner]);

    useEffect(() => {
        wheelNamesRef.current = wheelNames;
    }, [wheelNames]);

    const fireConfetti = useCallback(() => {
        const end = Date.now() + 3400;
        const colors = ['#f59e0b', '#10b981', '#fbbf24', '#fda4af', '#fffbeb'];
        const frame = () => {
            confetti({ particleCount: 5, angle: 60, spread: 60, origin: { x: 0.1, y: 0.65 }, colors });
            confetti({ particleCount: 5, angle: 120, spread: 60, origin: { x: 0.9, y: 0.65 }, colors });
            confetti({ particleCount: 4, spread: 80, origin: { x: 0.5, y: 0.45 }, colors });
            if (Date.now() < end) requestAnimationFrame(frame);
        };
        frame();
    }, []);

    const drawWheel = useCallback(
        (rotDeg: number, litIdx: number | null) => {
            renderLuckyDrawWheelCanvas(
                wheelCanvasRef.current,
                wheelContainerRef.current,
                wheelNames.length > 0 ? wheelNames : ['READY', 'FOR', 'DRAW'],
                rotDeg,
                litIdx
            );
        },
        [wheelNames]
    );

    useEffect(() => {
        const bgUrl = extractBgUrl(config.bg_image);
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
    }, [config.bg_image]);

    useEffect(() => {
        drawWheel(rotationRef.current, highlightedSliceIdx);
        const onResize = () => drawWheel(rotationRef.current, highlightedSliceIdx);
        window.addEventListener('resize', onResize);

        let ro: ResizeObserver | null = null;
        if (typeof ResizeObserver !== 'undefined' && wheelContainerRef.current) {
            ro = new ResizeObserver(() => drawWheel(rotationRef.current, highlightedSliceIdx));
            ro.observe(wheelContainerRef.current);
        }
        return () => {
            window.removeEventListener('resize', onResize);
            ro?.disconnect();
        };
    }, [drawWheel, highlightedSliceIdx, posterMeta?.isPortrait]);

    const loadStaticData = useCallback(async () => {
        try {
            const [cfg, list] = await Promise.all([
                fetchLuckyDrawConfig(scope, projectName),
                fetchLuckyDrawEntries(scope),
            ]);
            setConfig(cfg);
            setEntries(list);
        } catch (e) {
            console.error('Display load failed:', e);
        } finally {
            setLoading(false);
        }
    }, [scope, projectName]);

    // Handle incoming live spin / reveal / reset commands cleanly
    const handleLiveSignal = useCallback(
        (signal: LuckyDrawLiveSignal | null) => {
            if (!signal) return;

            const finishSpinReveal = (
                sig: LuckyDrawLiveSignal,
                namesSnapshot: string[],
                playCelebration: boolean
            ) => {
                if (spinRafRef.current !== null) {
                    cancelAnimationFrame(spinRafRef.current);
                    spinRafRef.current = null;
                }
                if (spinFinishTimerRef.current) {
                    clearTimeout(spinFinishTimerRef.current);
                    spinFinishTimerRef.current = null;
                }
                if (revealTimerRef.current) {
                    clearTimeout(revealTimerRef.current);
                    revealTimerRef.current = null;
                }
                rotationRef.current = sig.final_rot;
                setHighlightedSliceIdx(sig.primary_index);
                renderLuckyDrawWheelCanvas(
                    wheelCanvasRef.current,
                    wheelContainerRef.current,
                    namesSnapshot,
                    sig.final_rot,
                    sig.primary_index
                );
                setWinnerRoundName(sig.round_name);
                setWinnerNames(sig.winner_names || []);
                setWinnerModalOpen(true);
                setOverridePoolNames(null);
                setIsSpinning(false);
                if (playCelebration) {
                    fireConfetti();
                    playWheelCelebrationChime(
                        audioCtxRef.current,
                        winSoundRef.current,
                        isMutedRef.current
                    );
                }
                loadStaticData();
            };

            if (signal.status === 'idle') {
                if (spinRafRef.current !== null) {
                    cancelAnimationFrame(spinRafRef.current);
                    spinRafRef.current = null;
                }
                if (spinFinishTimerRef.current) {
                    clearTimeout(spinFinishTimerRef.current);
                    spinFinishTimerRef.current = null;
                }
                if (revealTimerRef.current) {
                    clearTimeout(revealTimerRef.current);
                    revealTimerRef.current = null;
                }
                if (signal.spin_id) dismissedSpinIdsRef.current.add(signal.spin_id);
                if (activeSpinIdRef.current) dismissedSpinIdsRef.current.add(activeSpinIdRef.current);
                lastIdleAtRef.current = Math.max(lastIdleAtRef.current, signal.started_at || Date.now());
                activeSpinIdRef.current = signal.spin_id || null;
                activeSpinExpectedEndRef.current = 0;
                setOverridePoolNames(null);
                setHighlightedSliceIdx(null);
                setWinnerModalOpen(false);
                setIsSpinning(false);
                loadStaticData();
                return;
            }

            if (signal.status === 'revealed') {
                if (
                    (signal.spin_id && dismissedSpinIdsRef.current.has(signal.spin_id)) ||
                    (signal.started_at || 0) < lastIdleAtRef.current
                ) {
                    return;
                }
                // Reveal immediately unless our live local wheel spin is still mid-flight
                const stillRunningOnTime =
                    isSpinningRef.current && Date.now() < activeSpinExpectedEndRef.current - 80;
                if (!stillRunningOnTime) {
                    const namesSnapshot =
                        signal.pool_names?.length > 0 ? signal.pool_names : wheelNamesRef.current;
                    const shouldCelebrate = isSpinningRef.current || activeSpinIdRef.current === signal.spin_id;
                    finishSpinReveal(signal, namesSnapshot, shouldCelebrate);
                }
                return;
            }

            if (signal.status === 'spinning') {
                // Ignore stale or already-dismissed spins
                if (
                    activeSpinIdRef.current === signal.spin_id ||
                    (signal.spin_id && dismissedSpinIdsRef.current.has(signal.spin_id)) ||
                    (signal.started_at || 0) < lastIdleAtRef.current
                ) {
                    return;
                }
                // Ignore stale signals older than 20s on initial mount
                if (Date.now() - (signal.started_at || 0) > 20000) return;

                activeSpinIdRef.current = signal.spin_id;

                if (spinRafRef.current !== null) cancelAnimationFrame(spinRafRef.current);
                if (spinFinishTimerRef.current) clearTimeout(spinFinishTimerRef.current);
                if (revealTimerRef.current) clearTimeout(revealTimerRef.current);

                const namesSnapshot =
                    signal.pool_names?.length > 0 ? signal.pool_names : wheelNamesRef.current;
                setOverridePoolNames(namesSnapshot);
                setWinnerModalOpen(false);
                setHighlightedSliceIdx(null);
                setIsSpinning(true);

                const total = Math.max(1, namesSnapshot.length);
                const stepDeg = 360 / total;
                const startRot = signal.start_rot;
                const finalRot = signal.final_rot;
                const totalDelta = finalRot - startRot;
                const duration = Math.max(1500, signal.duration_ms || 8000);
                const revealDelayMs = Math.max(0, signal.reveal_delay_ms ?? 500);
                activeSpinExpectedEndRef.current = Date.now() + duration;

                const startTime = performance.now();
                let lastSpokeStep = Math.floor(startRot / stepDeg);

                // Safety timer: guarantees reveal fires on time even if rAF is throttled in an unfocused tab
                spinFinishTimerRef.current = setTimeout(() => {
                    spinFinishTimerRef.current = null;
                    if (isSpinningRef.current && activeSpinIdRef.current === signal.spin_id) {
                        playWheelLockChime(audioCtxRef.current, isMutedRef.current);
                        finishSpinReveal(signal, namesSnapshot, true);
                    }
                }, duration + revealDelayMs + 120);

                const animateFrame = (now: number) => {
                    const elapsed = now - startTime;
                    const progress = Math.min(1, elapsed / duration);
                    const eased = 1 - Math.pow(1 - progress, 4.3);
                    const currentRot = startRot + totalDelta * eased;
                    rotationRef.current = currentRot;

                    const spokeStep = Math.floor(currentRot / stepDeg);
                    if (spokeStep !== lastSpokeStep) {
                        lastSpokeStep = spokeStep;
                        playWheelPegTick(audioCtxRef.current, isMutedRef.current, progress);
                        setPointerBounce(true);
                        setTimeout(() => setPointerBounce(false), 60);
                    }

                    renderLuckyDrawWheelCanvas(
                        wheelCanvasRef.current,
                        wheelContainerRef.current,
                        namesSnapshot,
                        currentRot,
                        null
                    );

                    if (progress < 1) {
                        spinRafRef.current = requestAnimationFrame(animateFrame);
                        return;
                    }

                    spinRafRef.current = null;
                    if (spinFinishTimerRef.current) {
                        clearTimeout(spinFinishTimerRef.current);
                        spinFinishTimerRef.current = null;
                    }
                    rotationRef.current = finalRot;
                    setHighlightedSliceIdx(signal.primary_index);
                    renderLuckyDrawWheelCanvas(
                        wheelCanvasRef.current,
                        wheelContainerRef.current,
                        namesSnapshot,
                        finalRot,
                        signal.primary_index
                    );
                    playWheelLockChime(audioCtxRef.current, isMutedRef.current);

                    revealTimerRef.current = setTimeout(() => {
                        revealTimerRef.current = null;
                        finishSpinReveal(signal, namesSnapshot, true);
                    }, revealDelayMs);
                };

                spinRafRef.current = requestAnimationFrame(animateFrame);
            }
        },
        [fireConfetti, loadStaticData]
    );

    useEffect(() => {
        handleLiveSignalRef.current = handleLiveSignal;
    }, [handleLiveSignal]);

    useEffect(() => {
        loadStaticDataRef.current = loadStaticData;
    }, [loadStaticData]);

    useEffect(() => {
        loadStaticDataRef.current();
        fetchLuckyDrawLiveSignal(scope).then((sig) => {
            if (sig && sig.status === 'revealed') {
                handleLiveSignalRef.current(sig);
            }
        });

        // 1. Same-device instant dual-screen BroadcastChannel
        let bc: BroadcastChannel | null = null;
        if (typeof BroadcastChannel !== 'undefined') {
            bc = new BroadcastChannel(`ld_live_${scope}`);
            bc.onmessage = (ev) => {
                if (ev.data?.type === 'spin_signal') {
                    handleLiveSignalRef.current(ev.data.payload as LuckyDrawLiveSignal);
                } else if (ev.data?.type === 'refresh_data') {
                    loadStaticDataRef.current();
                }
            };
        }

        // 2. Cross-device Supabase Realtime Broadcast + DB Watch (pinned stably per scope)
        const filterClause = scope === 'home' ? undefined : `project_id=eq.${scope}`;
        const rtChannel = supabase
            .channel(`ld_broadcast_${scope}`)
            .on('broadcast', { event: 'spin_signal' }, ({ payload }) => {
                handleLiveSignalRef.current(payload as LuckyDrawLiveSignal);
            })
            .on('broadcast', { event: 'refresh_data' }, () => {
                loadStaticDataRef.current();
            })
            .on(
                'postgres_changes',
                {
                    event: '*',
                    schema: 'public',
                    table: 'tool_states',
                    ...(filterClause ? { filter: filterClause } : {}),
                },
                (payload) => {
                    const toolName = (payload.new as any)?.tool_name || (payload.old as any)?.tool_name || '';
                    if (toolName.endsWith('live_signal')) {
                        const sig = (payload.new as any)?.current_state as LuckyDrawLiveSignal | undefined;
                        if (sig) handleLiveSignalRef.current(sig);
                    } else {
                        loadStaticDataRef.current();
                    }
                }
            )
            .subscribe();

        return () => {
            if (bc) bc.close();
            supabase.removeChannel(rtChannel);
            if (spinRafRef.current !== null) cancelAnimationFrame(spinRafRef.current);
            if (spinFinishTimerRef.current) clearTimeout(spinFinishTimerRef.current);
            if (revealTimerRef.current) clearTimeout(revealTimerRef.current);
            if (hideChromeTimerRef.current) clearTimeout(hideChromeTimerRef.current);
        };
    }, [scope]);

    // Sync fullscreen & hover auto-hide utility bar
    useEffect(() => {
        const handleFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
        document.addEventListener('fullscreenchange', handleFs);
        return () => document.removeEventListener('fullscreenchange', handleFs);
    }, []);

    const handleMouseActivity = () => {
        setControlsVisible(true);
        if (hideChromeTimerRef.current) clearTimeout(hideChromeTimerRef.current);
        hideChromeTimerRef.current = setTimeout(() => setControlsVisible(false), 2500);
    };

    const toggleFullscreen = async () => {
        ensureAudioContext();
        try {
            if (!document.fullscreenElement) {
                await document.documentElement.requestFullscreen();
            } else {
                await document.exitFullscreen();
            }
        } catch {
            setIsFullscreen((prev) => !prev);
        }
    };

    if (loading) {
        return (
            <div className="fixed inset-0 z-50 bg-emerald-950 flex flex-col items-center justify-center text-amber-200 gap-3">
                <i className="fa-solid fa-circle-notch fa-spin text-3xl text-amber-400" />
                <p className="text-xs font-bold tracking-widest uppercase">Connecting Stage Display...</p>
            </div>
        );
    }

    const isPortraitDualStage = Boolean(posterMeta?.isPortrait && posterMeta.url);

    return (
        <div
            onMouseMove={handleMouseActivity}
            onClick={() => ensureAudioContext()}
            className="fixed inset-0 z-20 w-screen h-screen overflow-hidden font-sans transition-all duration-500 ease-in-out select-none"
            style={{
                background: config.bg_image?.startsWith('url(') ? undefined : config.bg_image || EMERALD_VELVET_BG,
                backgroundImage: config.bg_image?.startsWith('url(') ? config.bg_image : undefined,
                backgroundSize: 'cover',
                backgroundPosition: isPortraitDualStage ? 'top center' : 'center',
            }}
        >
            {/* Adaptive Ambient Atmospheric Backdrop for Widescreen LED Stage when using Portrait Posters */}
            {isPortraitDualStage && posterMeta?.url && (
                <div className="hidden lg:block fixed inset-0 pointer-events-none z-0 overflow-hidden bg-slate-900">
                    <img
                        src={posterMeta.url}
                        alt=""
                        aria-hidden="true"
                        className="w-full h-full object-cover blur-3xl scale-110 brightness-90 saturate-125"
                    />
                    <div className="absolute inset-0 bg-gradient-to-br from-cyan-950/35 via-slate-950/30 to-emerald-950/45" />
                </div>
            )}

            {/* Backdrop Tint Overlay */}
            <div
                className="fixed inset-0 pointer-events-none z-0 transition-colors duration-300"
                style={{
                    backgroundColor:
                        config.mask_color === 'white'
                            ? `rgba(255, 255, 255, ${(config.mask_opacity || 0) / 100})`
                            : `rgba(0, 0, 0, ${(config.mask_opacity || 0) / 100})`,
                }}
            />

            {/* Hover-Only Subtle Stage Controls (invisible when mouse rests for pure LED output) */}
            <div
                className={`fixed top-5 right-5 z-[60] flex items-center gap-2 transition-opacity duration-500 ${
                    controlsVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
                }`}
            >
                <button
                    type="button"
                    onClick={() => {
                        ensureAudioContext();
                        setIsMuted((prev) => !prev);
                    }}
                    title={isMuted ? 'Unmute Stage Audio' : 'Mute Stage Audio'}
                    className="w-10 h-10 bg-emerald-950/80 hover:bg-emerald-900 backdrop-blur-md text-amber-100 rounded-full shadow-lg border border-amber-300/45 transition flex items-center justify-center"
                >
                    <i className={`fa-solid ${isMuted ? 'fa-volume-xmark text-rose-400' : 'fa-volume-high'}`} />
                </button>
                <button
                    type="button"
                    onClick={toggleFullscreen}
                    title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
                    className="w-10 h-10 bg-emerald-950/80 hover:bg-emerald-900 backdrop-blur-md text-amber-100 rounded-full shadow-lg border border-amber-300/45 transition flex items-center justify-center"
                >
                    <i className={`fa-solid ${isFullscreen ? 'fa-compress' : 'fa-expand'}`} />
                </button>
            </div>

            {/* PURE STAGE DISPLAY: ADAPTIVE DUAL-ZONE POSTER + WHEEL (16:9 LED) OR CLASSIC FULL-BLEED */}
            <div
                className={`relative z-10 h-screen w-full flex items-center justify-center ${
                    isPortraitDualStage
                        ? 'flex-col lg:flex-row lg:gap-10 xl:gap-14 px-6 lg:px-10 xl:px-16 py-4'
                        : 'flex-col px-6'
                }`}
            >
                {/* Left Framed Uncropped Portrait Poster (16:9 / LED desktop & landscape projector) */}
                {isPortraitDualStage && posterMeta?.url && (
                    <div className="hidden lg:flex flex-shrink-0 items-center justify-center">
                        <div
                            className="h-[84vh] max-h-[840px] max-w-[38vw] rounded-[28px] overflow-hidden shadow-[0_28px_80px_rgba(6,38,48,0.45)] ring-4 ring-white/90 bg-white"
                            style={{ aspectRatio: String(posterMeta.ratio || 723 / 1024) }}
                        >
                            <img
                                src={posterMeta.url}
                                alt={config.title || 'Event Poster'}
                                className="w-full h-full object-contain bg-white"
                            />
                        </div>
                    </div>
                )}

                {/* Right / Center Stage: ONLY Event Title + Giant Wheel */}
                <div className={`flex flex-col items-center justify-center ${isPortraitDualStage ? 'lg:flex-1 lg:min-w-0 h-full w-full' : 'h-full w-full'}`}>
                    {/* Event Title */}
                    {config.title.trim().length > 0 && (
                        <div
                            className={`w-full flex justify-center z-20 ${isPortraitDualStage ? 'mb-3 lg:mb-4' : 'mb-4'}`}
                            style={{ paddingTop: `${Math.max(8, (config.title_pos ?? 16) - 8)}px` }}
                        >
                            <div
                                className={`px-8 py-2 rounded-full backdrop-blur-md shadow-2xl border ${
                                    isPortraitDualStage
                                        ? 'bg-slate-950/84 border-amber-300/70'
                                        : 'bg-emerald-950/82 border-amber-300/60'
                                }`}
                            >
                                <h1
                                    className="font-black tracking-wide text-center leading-tight"
                                    style={{
                                        fontSize: `${Math.max(24, (config.title_size ?? 28) + 4)}px`,
                                        color: config.title_color || '#fef3c7',
                                    }}
                                >
                                    {config.title}
                                </h1>
                            </div>
                        </div>
                    )}

                    {/* Giant Wheel Stage */}
                    <div className="flex-1 w-full flex items-center justify-center pb-4 min-h-0">
                        <div
                            className={`relative flex items-center justify-center ${
                                isPortraitDualStage
                                    ? 'w-[min(70vh,620px)] h-[min(70vh,620px)] lg:w-[min(72vh,600px)] lg:h-[min(72vh,600px)] xl:w-[min(76vh,680px)] xl:h-[min(76vh,680px)]'
                                    : 'w-[min(78vh,720px)] h-[min(78vh,720px)]'
                            }`}
                        >
                            {/* Animated Top Pointer */}
                            <div
                                className={`absolute top-0 left-1/2 -translate-x-1/2 -translate-y-4 z-30 drop-shadow-[0_8px_16px_rgba(0,0,0,0.5)] pointer-events-none flex flex-col items-center transition-transform duration-75 ${
                                    pointerBounce ? '-rotate-12 scale-105' : 'rotate-0'
                                }`}
                            >
                                <div className="w-6 h-6 rounded-full bg-amber-300 border-2 border-emerald-950 -mb-2.5 shadow" />
                                <div className="w-0 h-0 border-l-[20px] border-l-transparent border-r-[20px] border-r-transparent border-t-[46px] border-t-rose-700" />
                            </div>

                            {/* Golden Halo Rim */}
                            <div
                                ref={wheelContainerRef}
                                className="w-full h-full rounded-full p-3 bg-gradient-to-br from-amber-200 via-amber-400 to-amber-200 shadow-[0_28px_80px_rgba(15,35,28,0.55)] relative flex items-center justify-center"
                            >
                                <div className="w-full h-full rounded-full bg-emerald-950 overflow-hidden flex items-center justify-center relative">
                                    <canvas ref={wheelCanvasRef} className="block" />
                                </div>
                                <div className="absolute w-16 h-16 rounded-full bg-gradient-to-br from-emerald-900 to-emerald-950 border-2 border-amber-300 shadow-[0_0_24px_rgba(0,0,0,0.5)] flex items-center justify-center pointer-events-none">
                                    <span className="text-[11px] font-black tracking-widest text-amber-200 uppercase">
                                        {scope === 'home' ? 'ZTO' : 'DRAW'}
                                    </span>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* FULL-STAGE WINNER CELEBRATION REVEAL (Controlled remotely from Admin Console) */}
            <div
                aria-hidden={!winnerModalOpen}
                className={`fixed inset-0 z-[100] flex items-center justify-center bg-black/82 backdrop-blur-md transition-all duration-500 ${
                    winnerModalOpen ? 'visible opacity-100 pointer-events-auto' : 'invisible opacity-0 pointer-events-none'
                }`}
            >
                <div
                    className={`w-[92%] max-w-4xl max-h-[88vh] rounded-3xl border-4 border-amber-300 flex flex-col relative overflow-hidden transition-all duration-700 ${
                        winnerModalOpen ? 'scale-100 translate-y-0 opacity-100' : 'scale-75 translate-y-8 opacity-0'
                    } bg-gradient-to-br from-emerald-950 via-emerald-900 to-teal-950 shadow-[0_30px_100px_rgba(245,158,11,0.35)]`}
                >
                    <div
                        className="absolute -inset-24 opacity-20 pointer-events-none animate-[spin_28s_linear_infinite]"
                        style={{
                            background:
                                'repeating-conic-gradient(from 0deg, rgba(251,191,36,0.4) 0deg 10deg, transparent 10deg 20deg)',
                        }}
                    />

                    <div className="text-center pt-12 pb-3 px-6 z-10">
                        <div className="inline-flex items-center gap-2 bg-amber-400/20 border border-amber-300/60 text-amber-200 text-xs sm:text-sm font-black uppercase tracking-[0.22em] px-5 py-1.5 rounded-full mb-4 animate-bounce">
                            <i className="fa-solid fa-crown text-amber-300" />
                            {winnerRoundName || 'Official Winner'}
                        </div>
                        <p className="text-amber-100/80 text-xs sm:text-sm font-bold uppercase tracking-[0.22em] mb-1">
                            {config.title || projectName || 'Lucky Draw'}
                        </p>
                        <h2
                            className="text-amber-300 font-black text-4xl sm:text-6xl uppercase tracking-widest drop-shadow-xl"
                            style={{ textShadow: '0 4px 18px rgba(0,0,0,0.65)' }}
                        >
                            Congratulations
                        </h2>
                    </div>

                    <div className="flex-1 overflow-y-auto px-8 pb-12 pt-4 z-10 text-center flex flex-col items-center justify-center gap-4">
                        {winnerNames.map((name, i) => (
                            <div
                                key={i}
                                className="bg-gradient-to-r from-emerald-950/75 via-emerald-900/80 to-emerald-950/75 backdrop-blur-md text-white font-black text-4xl sm:text-5xl md:text-6xl py-8 px-10 rounded-2xl border-2 border-amber-300 shadow-[0_0_45px_rgba(251,191,36,0.32)] w-full max-w-3xl"
                                style={{ textShadow: '0 3px 14px rgba(0,0,0,0.6)' }}
                            >
                                <div>{name}</div>
                            </div>
                        ))}
                    </div>
                </div>
            </div>

            <audio ref={winSoundRef} src="/assets/celebrate.mp3" preload="metadata" />
        </div>
    );
}
