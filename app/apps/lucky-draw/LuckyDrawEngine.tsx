'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import confetti from 'canvas-confetti';
import Swal from 'sweetalert2';
import Link from 'next/link';
import { QRCodeCanvas } from 'qrcode.react';
import { supabase } from '@/lib/supabaseClient';
import {
    CLASSIC_GRADIENT_BG,
    EMERALD_VELVET_BG,
    LuckyDrawConfig,
    LuckyDrawEntry,
    LuckyDrawLiveSignal,
    LuckyDrawRound,
    LuckyDrawScope,
    MIDNIGHT_GOLD_BG,
    SECRET_GARDEN_BG,
    SKA_POSTER_BG,
    addLuckyDrawEntry,
    clearLuckyDrawEntries,
    defaultLuckyDrawConfig,
    deleteLuckyDrawEntries,
    deleteLuckyDrawEntry,
    extractBgUrl,
    fetchLuckyDrawBundle,
    importMasterNamesToWheel,
    normWheelDeg,
    normalizeGuestName,
    parseMasterRosterText,
    playWheelCelebrationChime,
    playWheelLockChime,
    playWheelPegTick,
    recordSpinRoundAndMarkWinners,
    renderLuckyDrawWheelCanvas,
    resetAllRoundsAndWinners,
    undoWholeRound,
    undoWinnerInRound,
    updateLuckyDrawEntry,
    uploadLuckyDrawBackground,
    upsertLuckyDrawConfig,
    upsertLuckyDrawLiveSignal,
} from '@/lib/luckyDraw';

type LuckyDrawEngineProps = {
    scope: LuckyDrawScope;
    projectName?: string;
    projectVenue?: string | null;
    backHref: string;
};

export default function LuckyDrawEngine({
    scope,
    projectName,
    projectVenue,
    backHref,
}: LuckyDrawEngineProps) {
    const [dbStatus, setDbStatus] = useState<'online' | 'offline'>('offline');
    const [loading, setLoading] = useState(true);
    const [config, setConfig] = useState<LuckyDrawConfig>(() => defaultLuckyDrawConfig(scope, projectName));
    const [entries, setEntries] = useState<LuckyDrawEntry[]>([]);
    const [rounds, setRounds] = useState<LuckyDrawRound[]>([]);

    // Left Sidebar Tabs: Wheel | Pending Filter | Master List
    const [leftTab, setLeftTab] = useState<'wheel' | 'pending' | 'master'>('wheel');
    const [searchQuery, setSearchQuery] = useState('');
    const [quickAddName, setQuickAddName] = useState('');
    const [addingGuest, setAddingGuest] = useState(false);
    const [busyRowId, setBusyRowId] = useState<string | null>(null);
    const [selectedApprovedIds, setSelectedApprovedIds] = useState<string[]>([]);
    const [deletingBulk, setDeletingBulk] = useState(false);
    const [newMasterSingle, setNewMasterSingle] = useState('');

    // Master List Bulk Import Modal
    const [importModalOpen, setImportModalOpen] = useState(false);
    const [importText, setImportText] = useState('');
    const [importingMaster, setImportingMaster] = useState(false);

    // QR Code Poster Modal
    const [qrModalOpen, setQrModalOpen] = useState(false);
    const [copiedQrLink, setCopiedQrLink] = useState(false);
    const [originUrl, setOriginUrl] = useState('https://ztoevent.com');

    // Stage Spin & Round Naming State
    const [roundNameInput, setRoundNameInput] = useState('Draw #1');
    const [roundNameTouched, setRoundNameTouched] = useState(false);
    const [isSpinning, setIsSpinning] = useState(false);
    const [pointerBounce, setPointerBounce] = useState(false);
    const [highlightedSliceIdx, setHighlightedSliceIdx] = useState<number | null>(null);
    const [settingsOpen, setSettingsOpen] = useState(false);
    const [mobileDrawer, setMobileDrawer] = useState<'none' | 'left' | 'winners'>('none');
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [isMuted, setIsMuted] = useState(false);

    // Winner Celebration Overlay State
    const [bigWinnerModalOpen, setBigWinnerModalOpen] = useState(false);
    const [bigWinnerNames, setBigWinnerNames] = useState<string[]>([]);
    const [bigWinnerRoundName, setBigWinnerRoundName] = useState('');

    // Settings input states
    const [customBgInput, setCustomBgInput] = useState('');
    const [uploadingBg, setUploadingBg] = useState(false);

    const wheelCanvasRef = useRef<HTMLCanvasElement>(null);
    const wheelContainerRef = useRef<HTMLDivElement>(null);
    const winSoundRef = useRef<HTMLAudioElement>(null);
    const audioCtxRef = useRef<AudioContext | null>(null);
    const spinRafRef = useRef<number | null>(null);
    const postStopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const rotationRef = useRef<number>(0);
    const isEditingTitleRef = useRef(false);
    const pendingLocalSaveAtRef = useRef<number>(0);
    const debouncedSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const debouncedPatchRef = useRef<Partial<LuckyDrawConfig>>({});
    const broadcastChannelRef = useRef<BroadcastChannel | null>(null);
    const rtBroadcastChannelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
    const activeLiveSignalRef = useRef<LuckyDrawLiveSignal | null>(null);

    const isMutedRef = useRef(isMuted);
    useEffect(() => {
        isMutedRef.current = isMuted;
    }, [isMuted]);

    useEffect(() => {
        if (typeof window !== 'undefined' && window.location?.origin) {
            setOriginUrl(window.location.origin);
        }
    }, []);

    // Derived Pools
    const wheelEntries = useMemo(() => {
        return entries.filter((e) => {
            if (e.status !== 'approved') return false;
            if (config.rule_remove_winner && e.won_prize) return false;
            return true;
        });
    }, [entries, config.rule_remove_winner]);

    const pendingEntries = useMemo(
        () => entries.filter((e) => e.status === 'pending'),
        [entries]
    );

    // Pull out any duplicate / same normalized names currently inside the Wheel
    const duplicateWheelGroups = useMemo(() => {
        const grouped = new Map<string, LuckyDrawEntry[]>();
        for (const e of wheelEntries) {
            const arr = grouped.get(e.normalized_name) || [];
            arr.push(e);
            grouped.set(e.normalized_name, arr);
        }
        return Array.from(grouped.entries())
            .filter(([, arr]) => arr.length > 1)
            .map(([norm, items]) => ({ norm, items }));
    }, [wheelEntries]);

    const duplicateWheelExtraCount = useMemo(
        () => duplicateWheelGroups.reduce((sum, g) => sum + g.items.length - 1, 0),
        [duplicateWheelGroups]
    );

    const filterBadgeCount = pendingEntries.length + duplicateWheelExtraCount;

    const masterList = useMemo(() => config.master_list || [], [config.master_list]);

    const filteredWheelEntries = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        if (!q) return wheelEntries;
        return wheelEntries.filter((e) => e.name.toLowerCase().includes(q));
    }, [wheelEntries, searchQuery]);

    useEffect(() => {
        const validIds = new Set(wheelEntries.map((e) => e.id));
        setSelectedApprovedIds((prev) => {
            const next = prev.filter((id) => validIds.has(id));
            return next.length === prev.length ? prev : next;
        });
    }, [wheelEntries]);

    const filteredPendingEntries = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        if (!q) return pendingEntries;
        return pendingEntries.filter((e) => e.name.toLowerCase().includes(q));
    }, [pendingEntries, searchQuery]);

    const filteredMasterList = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        if (!q) return masterList;
        return masterList.filter((name) => name.toLowerCase().includes(q));
    }, [masterList, searchQuery]);

    const nextDefaultRoundName = useCallback(
        (existingRoundsCount: number) => `Draw #${existingRoundsCount + 1}`,
        []
    );

    const refreshData = useCallback(
        async (preserveRoundInput = true) => {
            try {
                const bundle = await fetchLuckyDrawBundle(scope, projectName);
                setConfig((prev) => {
                    const editingActive =
                        isEditingTitleRef.current || Date.now() - pendingLocalSaveAtRef.current < 1800;
                    if (!editingActive) return bundle.config;
                    return {
                        ...bundle.config,
                        title: prev.title,
                        title_size: prev.title_size,
                        title_pos: prev.title_pos,
                        title_color: prev.title_color,
                        mask_opacity: prev.mask_opacity,
                    };
                });
                setEntries(bundle.entries);
                setRounds(bundle.rounds);
                setDbStatus('online');
                if (!preserveRoundInput && !roundNameTouched) {
                    setRoundNameInput(nextDefaultRoundName(bundle.rounds.length));
                }
            } catch (e) {
                console.error('Lucky draw load failed:', e);
                setDbStatus('offline');
            } finally {
                setLoading(false);
            }
        },
        [scope, projectName, nextDefaultRoundName, roundNameTouched]
    );

    const refreshDataRef = useRef(refreshData);
    useEffect(() => {
        refreshDataRef.current = refreshData;
    }, [refreshData]);

    useEffect(() => {
        refreshDataRef.current(false);

        const channelName = `lucky-draw:${scope}`;
        const filterClause = scope === 'home' ? undefined : `project_id=eq.${scope}`;

        if (typeof BroadcastChannel !== 'undefined') {
            broadcastChannelRef.current = new BroadcastChannel(`ld_live_${scope}`);
        }

        const rtLive = supabase.channel(`ld_broadcast_${scope}`).subscribe();
        rtBroadcastChannelRef.current = rtLive;

        const channel = supabase
            .channel(channelName)
            .on(
                'postgres_changes',
                {
                    event: '*',
                    schema: 'public',
                    table: 'tool_states',
                    ...(filterClause ? { filter: filterClause } : {}),
                },
                () => {
                    refreshDataRef.current(true);
                }
            )
            .subscribe((status) => {
                if (status === 'SUBSCRIBED') setDbStatus('online');
            });

        return () => {
            broadcastChannelRef.current?.close();
            broadcastChannelRef.current = null;
            supabase.removeChannel(rtLive);
            rtBroadcastChannelRef.current = null;
            supabase.removeChannel(channel);
            if (spinRafRef.current !== null) cancelAnimationFrame(spinRafRef.current);
            if (postStopTimerRef.current) clearTimeout(postStopTimerRef.current);
            if (debouncedSaveTimerRef.current) clearTimeout(debouncedSaveTimerRef.current);
        };
    }, [scope]);

    const broadcastRefresh = useCallback(() => {
        broadcastChannelRef.current?.postMessage({ type: 'refresh_data' });
        rtBroadcastChannelRef.current
            ?.send({ type: 'broadcast', event: 'refresh_data', payload: {} })
            .catch(() => { });
    }, []);

    const emitLiveSignal = useCallback(
        (signal: LuckyDrawLiveSignal) => {
            activeLiveSignalRef.current = signal;
            broadcastChannelRef.current?.postMessage({ type: 'spin_signal', payload: signal });
            rtBroadcastChannelRef.current
                ?.send({ type: 'broadcast', event: 'spin_signal', payload: signal })
                .catch(() => { });
            upsertLuckyDrawLiveSignal(scope, signal).catch((err) => {
                console.warn('Stage live signal sync warning:', err);
            });
        },
        [scope]
    );

    const emitIdleSignal = useCallback(() => {
        const idleSignal: LuckyDrawLiveSignal = {
            spin_id: activeLiveSignalRef.current?.spin_id || `idle-${Date.now()}`,
            pool_names: [],
            primary_index: 0,
            winner_names: [],
            round_name: '',
            start_rot: rotationRef.current,
            final_rot: rotationRef.current,
            duration_ms: 0,
            reveal_delay_ms: 0,
            started_at: Date.now(),
            status: 'idle',
        };
        emitLiveSignal(idleSignal);
        broadcastRefresh();
    }, [emitLiveSignal, broadcastRefresh]);

    // Sync browser fullscreen state
    useEffect(() => {
        const handleFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
        document.addEventListener('fullscreenchange', handleFsChange);
        return () => document.removeEventListener('fullscreenchange', handleFsChange);
    }, []);

    const toggleFullscreen = async () => {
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

    // Immediate config sync (checkboxes, buttons, uploads) — never clobbers an active title input
    const patchConfig = async (patch: Partial<LuckyDrawConfig>) => {
        pendingLocalSaveAtRef.current = Date.now();
        setConfig((prev) => ({ ...prev, ...patch }));
        try {
            await upsertLuckyDrawConfig(scope, patch, projectName);
            broadcastRefresh();
        } catch (err: any) {
            Swal.fire('Save Error', err?.message || 'Could not update Lucky Draw settings.', 'error');
        }
    };

    // Debounced config sync (title typing & sliders) so fast keystrokes / IME never jitter or overwrite
    const patchConfigDebounced = (patch: Partial<LuckyDrawConfig>) => {
        pendingLocalSaveAtRef.current = Date.now();
        setConfig((prev) => ({ ...prev, ...patch }));
        debouncedPatchRef.current = { ...debouncedPatchRef.current, ...patch };
        if (debouncedSaveTimerRef.current) clearTimeout(debouncedSaveTimerRef.current);
        debouncedSaveTimerRef.current = setTimeout(async () => {
            const payload = debouncedPatchRef.current;
            debouncedPatchRef.current = {};
            try {
                pendingLocalSaveAtRef.current = Date.now();
                await upsertLuckyDrawConfig(scope, payload, projectName);
                broadcastRefresh();
            } catch (err: any) {
                Swal.fire('Save Error', err?.message || 'Could not save Lucky Draw settings.', 'error');
            }
        }, 450);
    };

    // Synthesized Web Audio peg ticks + celebration chimes
    const ensureAudioContext = () => {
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
    };

    const playPegTick = useCallback((slowFactor = 0.5) => {
        playWheelPegTick(audioCtxRef.current, isMutedRef.current, slowFactor);
    }, []);

    const playLockChime = useCallback(() => {
        playWheelLockChime(audioCtxRef.current, isMutedRef.current);
    }, []);

    const playCelebrationFanfare = useCallback(() => {
        playWheelCelebrationChime(audioCtxRef.current, winSoundRef.current, isMutedRef.current);
    }, []);

    // Custom high-DPI Canvas Wheel Renderer (shared with Stage Display)
    const drawWheelCanvas = useCallback(
        (rotDeg: number, sliceHighlight: number | null = highlightedSliceIdx) => {
            const items =
                wheelEntries.length > 0
                    ? wheelEntries.map((p) => p.name)
                    : ['SCAN QR', 'OR', 'ADD GUESTS', 'TO', 'START'];
            renderLuckyDrawWheelCanvas(
                wheelCanvasRef.current,
                wheelContainerRef.current,
                items,
                rotDeg,
                sliceHighlight
            );
        },
        [wheelEntries, highlightedSliceIdx]
    );

    useEffect(() => {
        drawWheelCanvas(rotationRef.current, highlightedSliceIdx);
        const onResize = () => drawWheelCanvas(rotationRef.current, highlightedSliceIdx);
        window.addEventListener('resize', onResize);
        return () => window.removeEventListener('resize', onResize);
    }, [drawWheelCanvas, highlightedSliceIdx]);

    const fireConfetti = () => {
        const end = Date.now() + 3400;
        const colors = ['#f59e0b', '#10b981', '#fbbf24', '#fda4af', '#fffbeb'];
        const frame = () => {
            confetti({ particleCount: 5, angle: 60, spread: 60, origin: { x: 0.1, y: 0.65 }, colors });
            confetti({ particleCount: 5, angle: 120, spread: 60, origin: { x: 0.9, y: 0.65 }, colors });
            confetti({ particleCount: 4, spread: 80, origin: { x: 0.5, y: 0.45 }, colors });
            if (Date.now() < end) requestAnimationFrame(frame);
        };
        frame();
    };

    const startSpin = () => {
        if (isSpinning) return;
        if (wheelEntries.length === 0) {
            Swal.fire('Wheel Empty', 'No eligible participants in the wheel yet. Add guests or approve QR check-ins.', 'info');
            return;
        }
        const effectiveDrawCount = Math.max(1, config.draw_count || 1);
        if (effectiveDrawCount > wheelEntries.length) {
            Swal.fire('Not Enough Participants', `Only ${wheelEntries.length} participant(s) in wheel right now.`, 'warning');
            return;
        }

        ensureAudioContext();
        if (winSoundRef.current) {
            winSoundRef.current.volume = 1;
        }

        if (spinRafRef.current !== null) {
            cancelAnimationFrame(spinRafRef.current);
            spinRafRef.current = null;
        }
        if (postStopTimerRef.current) {
            clearTimeout(postStopTimerRef.current);
            postStopTimerRef.current = null;
        }

        const nextRoundNum = rounds.length + 1;
        const activeRoundTitle = roundNameInput.trim() || `Draw #${nextRoundNum}`;

        setHighlightedSliceIdx(null);
        setBigWinnerModalOpen(false);
        setIsSpinning(true);

        const poolSnapshot = [...wheelEntries];
        const total = poolSnapshot.length;
        const stepDeg = 360 / total;
        const pickCount = Math.min(effectiveDrawCount, total);

        const pickedIndices: number[] = [];
        const usedIdx = new Set<number>();
        while (pickedIndices.length < pickCount) {
            const r = Math.floor(Math.random() * total);
            if (!usedIdx.has(r)) {
                usedIdx.add(r);
                pickedIndices.push(r);
            }
        }

        const primaryIndex = pickedIndices[0];
        const pickedRows = pickedIndices.map((idx) => poolSnapshot[idx]);

        const spinId =
            typeof crypto !== 'undefined' && crypto.randomUUID
                ? crypto.randomUUID()
                : `spin-${Date.now()}`;
        const startRot = rotationRef.current;
        const jitterInsideSlice = (Math.random() - 0.5) * stepDeg * 0.45;
        const targetMod = normWheelDeg(-(primaryIndex + 0.5) * stepDeg + jitterInsideSlice);
        const currentMod = normWheelDeg(startRot);
        const forwardAlign = normWheelDeg(targetMod - currentMod);
        const duration = Math.max(1500, config.spin_duration_ms || 8000);
        const extraSpins = duration >= 7000 ? 11 : duration >= 5000 ? 8 : 5;
        const totalDelta = extraSpins * 360 + forwardAlign;
        const finalRot = startRot + totalDelta;
        const revealDelayMs = Math.max(0, config.reveal_delay_ms ?? 500);

        const spinSignal: LuckyDrawLiveSignal = {
            spin_id: spinId,
            pool_names: poolSnapshot.map((r) => r.name),
            primary_index: primaryIndex,
            winner_names: pickedRows.map((r) => r.name),
            round_name: activeRoundTitle,
            start_rot: startRot,
            final_rot: finalRot,
            duration_ms: duration,
            reveal_delay_ms: revealDelayMs,
            started_at: Date.now(),
            status: 'spinning',
        };
        emitLiveSignal(spinSignal);

        const startTime = performance.now();
        let lastSpokeStep = Math.floor(startRot / stepDeg);

        const animateFrame = (now: number) => {
            const elapsed = now - startTime;
            const progress = Math.min(1, elapsed / duration);
            const eased = 1 - Math.pow(1 - progress, 4.3);
            const currentRot = startRot + totalDelta * eased;
            rotationRef.current = currentRot;

            const spokeStep = Math.floor(currentRot / stepDeg);
            if (spokeStep !== lastSpokeStep) {
                lastSpokeStep = spokeStep;
                playPegTick(progress);
                setPointerBounce(true);
                setTimeout(() => setPointerBounce(false), 60);
            }

            drawWheelCanvas(currentRot, null);

            if (progress < 1) {
                spinRafRef.current = requestAnimationFrame(animateFrame);
                return;
            }

            spinRafRef.current = null;
            rotationRef.current = finalRot;
            setHighlightedSliceIdx(primaryIndex);
            drawWheelCanvas(finalRot, primaryIndex);
            playLockChime();

            // Trigger 0.5s reveal delay immediately after landing while committing round + winners in parallel!
            postStopTimerRef.current = setTimeout(() => {
                setBigWinnerRoundName(activeRoundTitle);
                setBigWinnerNames(pickedRows.map((r) => r.name));
                setBigWinnerModalOpen(true);
                fireConfetti();
                playCelebrationFanfare();
                setIsSpinning(false);
                if (config.rule_auto_round_names) {
                    setRoundNameInput(`Draw #${nextRoundNum + 1}`);
                    setRoundNameTouched(false);
                }
                emitLiveSignal({ ...spinSignal, status: 'revealed' });
            }, revealDelayMs);

            recordSpinRoundAndMarkWinners(scope, {
                roundNumber: nextRoundNum,
                roundName: activeRoundTitle,
                drawCount: effectiveDrawCount,
                removeAfterWin: config.rule_remove_winner,
                pickedEntries: pickedRows,
            })
                .then(() => {
                    refreshData(true);
                    broadcastRefresh();
                })
                .catch((err) => {
                    console.error('Commit round failed:', err);
                    Swal.fire('Sync Warning', 'Winner drawn, but cloud save failed. Check connection.', 'warning');
                });
        };

        spinRafRef.current = requestAnimationFrame(animateFrame);
    };

    // Wheel Participant Handlers (+ / -)
    const handleQuickAddWheelGuest = async (e: React.FormEvent) => {
        e.preventDefault();
        const trimmed = quickAddName.trim();
        if (!trimmed || addingGuest) return;
        setAddingGuest(true);
        try {
            await addLuckyDrawEntry(scope, trimmed, { status: 'approved', source: 'manual' });
            setQuickAddName('');
            await refreshData(true);
            broadcastRefresh();
        } catch (err: any) {
            Swal.fire('Add Failed', err?.message || 'Could not add participant.', 'error');
        } finally {
            setAddingGuest(false);
        }
    };

    const handleRemoveWheelGuest = async (entry: LuckyDrawEntry) => {
        if (isSpinning || busyRowId || deletingBulk) return;
        setBusyRowId(entry.id);
        try {
            await deleteLuckyDrawEntry(entry.id);
            setEntries((prev) => prev.filter((x) => x.id !== entry.id));
            setSelectedApprovedIds((prev) => prev.filter((id) => id !== entry.id));
            broadcastRefresh();
        } catch (err: any) {
            Swal.fire('Delete Failed', err?.message || 'Could not delete approved guest.', 'error');
        } finally {
            setBusyRowId(null);
        }
    };

    const toggleApprovedSelect = (entryId: string) => {
        setSelectedApprovedIds((prev) =>
            prev.includes(entryId) ? prev.filter((id) => id !== entryId) : [...prev, entryId]
        );
    };

    const visibleApprovedIds = useMemo(
        () => filteredWheelEntries.map((e) => e.id),
        [filteredWheelEntries]
    );

    const allVisibleSelected =
        visibleApprovedIds.length > 0 &&
        visibleApprovedIds.every((id) => selectedApprovedIds.includes(id));

    const toggleSelectAllVisibleApproved = () => {
        if (allVisibleSelected) {
            const visibleSet = new Set(visibleApprovedIds);
            setSelectedApprovedIds((prev) => prev.filter((id) => !visibleSet.has(id)));
        } else {
            setSelectedApprovedIds((prev) => Array.from(new Set([...prev, ...visibleApprovedIds])));
        }
    };

    const handleDeleteSelectedApproved = async () => {
        if (isSpinning || deletingBulk || selectedApprovedIds.length === 0) return;
        const count = selectedApprovedIds.length;
        const res = await Swal.fire({
            title: `Delete ${count} Approved Name${count > 1 ? 's' : ''}?`,
            text: 'Selected names will be removed from the Approved Lucky Draw Wheel list.',
            icon: 'warning',
            showCancelButton: true,
            confirmButtonColor: '#dc2626',
            confirmButtonText: `Delete (${count})`,
        });
        if (!res.isConfirmed) return;

        setDeletingBulk(true);
        try {
            const deleteSet = new Set(selectedApprovedIds);
            await deleteLuckyDrawEntries(selectedApprovedIds);
            setEntries((prev) => prev.filter((x) => !deleteSet.has(x.id)));
            setSelectedApprovedIds([]);
            setHighlightedSliceIdx(null);
            broadcastRefresh();
        } catch (err: any) {
            Swal.fire('Delete Failed', err?.message || 'Could not delete selected names.', 'error');
        } finally {
            setDeletingBulk(false);
        }
    };

    const handleDeleteAllApproved = async () => {
        const targets = searchQuery.trim() ? filteredWheelEntries : wheelEntries;
        if (isSpinning || deletingBulk || targets.length === 0) return;
        const isFiltered = Boolean(searchQuery.trim());
        const res = await Swal.fire({
            title: isFiltered
                ? `Delete ${targets.length} Matching Approved Name${targets.length > 1 ? 's' : ''}?`
                : `Delete All ${targets.length} Approved Names?`,
            text: 'Removes them from the active Approved Lucky Draw Wheel list only. Pending Filter queue, Master List, and recorded Rounds are untouched.',
            icon: 'warning',
            showCancelButton: true,
            confirmButtonColor: '#dc2626',
            confirmButtonText: isFiltered ? `Delete (${targets.length})` : 'Delete All Approved',
        });
        if (!res.isConfirmed) return;

        setDeletingBulk(true);
        try {
            const ids = targets.map((t) => t.id);
            const deleteSet = new Set(ids);
            await deleteLuckyDrawEntries(ids);
            setEntries((prev) => prev.filter((x) => !deleteSet.has(x.id)));
            setSelectedApprovedIds([]);
            setHighlightedSliceIdx(null);
            broadcastRefresh();
        } catch (err: any) {
            Swal.fire('Delete Failed', err?.message || 'Could not clear approved names.', 'error');
        } finally {
            setDeletingBulk(false);
        }
    };

    // Pending Filter Approval Handlers
    const handleApprovePending = async (entry: LuckyDrawEntry, alsoAddToMaster = false) => {
        if (busyRowId) return;
        setBusyRowId(entry.id);
        try {
            await updateLuckyDrawEntry(entry, {
                status: 'approved',
                matched_master_name: alsoAddToMaster ? entry.name : entry.matched_master_name,
            });
            if (alsoAddToMaster) {
                const exists = masterList.some(
                    (m) => normalizeGuestName(m) === entry.normalized_name
                );
                if (!exists) {
                    await patchConfig({ master_list: [...masterList, entry.name] });
                }
            }
            await refreshData(true);
            broadcastRefresh();
        } catch (err: any) {
            Swal.fire('Approve Failed', err?.message || 'Could not approve guest.', 'error');
        } finally {
            setBusyRowId(null);
        }
    };

    const handleRejectPending = async (entry: LuckyDrawEntry) => {
        if (busyRowId) return;
        setBusyRowId(entry.id);
        try {
            await deleteLuckyDrawEntry(entry.id);
            setEntries((prev) => prev.filter((x) => x.id !== entry.id));
            broadcastRefresh();
        } catch (err: any) {
            Swal.fire('Reject Failed', err?.message || 'Could not remove pending entry.', 'error');
        } finally {
            setBusyRowId(null);
        }
    };

    const handleApproveAllPending = async () => {
        if (pendingEntries.length === 0) return;
        const res = await Swal.fire({
            title: `Approve All ${pendingEntries.length} Pending Guests?`,
            text: 'All pending QR guests will enter the active Lucky Draw Wheel immediately.',
            icon: 'question',
            showCancelButton: true,
            confirmButtonText: 'Approve All',
        });
        if (!res.isConfirmed) return;

        await Promise.all(
            pendingEntries.map((entry) => updateLuckyDrawEntry(entry, { status: 'approved' }))
        );
        await refreshData(true);
        broadcastRefresh();
    };

    // Master List Handlers
    const handleImportMasterSubmit = async () => {
        const parsed = parseMasterRosterText(importText);
        if (parsed.length === 0) {
            Swal.fire('No Names Found', 'Please paste at least one valid name.', 'info');
            return;
        }
        setImportingMaster(true);
        try {
            const existingNorms = new Set(masterList.map((n) => normalizeGuestName(n)));
            const merged = [...masterList];
            let added = 0;
            for (const name of parsed) {
                const norm = normalizeGuestName(name);
                if (!existingNorms.has(norm)) {
                    existingNorms.add(norm);
                    merged.push(name);
                    added++;
                }
            }
            await patchConfig({ master_list: merged });
            setImportModalOpen(false);
            setImportText('');
            Swal.fire(
                'Master List Updated',
                `Added ${added} new name(s). Total Master List: ${merged.length}.`,
                'success'
            );
        } finally {
            setImportingMaster(false);
        }
    };

    const handleAddSingleMaster = async (e: React.FormEvent) => {
        e.preventDefault();
        const trimmed = newMasterSingle.replace(/\s+/g, ' ').trim();
        if (!trimmed) return;
        const norm = normalizeGuestName(trimmed);
        if (masterList.some((m) => normalizeGuestName(m) === norm)) {
            setNewMasterSingle('');
            return;
        }
        await patchConfig({ master_list: [...masterList, trimmed] });
        setNewMasterSingle('');
    };

    const handleRemoveMasterItem = async (nameToRemove: string) => {
        const next = masterList.filter((m) => m !== nameToRemove);
        await patchConfig({ master_list: next });
    };

    const handlePushMasterToWheel = async () => {
        if (masterList.length === 0) {
            Swal.fire('Master List Empty', 'Import or add names to the Master List first.', 'info');
            return;
        }
        const res = await Swal.fire({
            title: `Send ${masterList.length} Master List Name(s) to Wheel?`,
            text: 'Non-duplicate names from Master List will be placed straight into the active spin wheel.',
            icon: 'question',
            showCancelButton: true,
            confirmButtonText: 'Send to Wheel',
        });
        if (!res.isConfirmed) return;
        const countAdded = await importMasterNamesToWheel(scope, masterList);
        await refreshData(true);
        broadcastRefresh();
        setLeftTab('wheel');
        Swal.fire('Added to Wheel', `Added ${countAdded} participant(s) onto the spinning wheel.`, 'success');
    };

    // Winners & Round History Handlers
    const handleUndoSingleWinner = async (round: LuckyDrawRound, entryId: string, winnerName: string) => {
        const res = await Swal.fire({
            title: 'Return Guest to Pool?',
            text: `Remove "${winnerName}" from "${round.round_name}"?`,
            icon: 'question',
            showCancelButton: true,
            confirmButtonText: 'Return to Wheel',
        });
        if (!res.isConfirmed) return;
        await undoWinnerInRound(scope, round, entryId, entries, rounds.filter((r) => r.id !== round.id));
        await refreshData(true);
        broadcastRefresh();
    };

    const handleUndoEntireRound = async (round: LuckyDrawRound) => {
        const res = await Swal.fire({
            title: `Undo "${round.round_name}"?`,
            text: `Removes this spin record and returns its ${round.winners.length} winner(s) back to the wheel.`,
            icon: 'warning',
            showCancelButton: true,
            confirmButtonText: 'Undo Round',
        });
        if (!res.isConfirmed) return;
        await undoWholeRound(round, entries, rounds);
        await refreshData(true);
        broadcastRefresh();
    };

    const handleResetAllRounds = async () => {
        if (rounds.length === 0 && !entries.some((e) => e.won_prize)) {
            Swal.fire('Already Clean', 'No recorded rounds or winners yet.', 'info');
            return;
        }
        const res = await Swal.fire({
            title: 'Reset All Winners & Rounds?',
            text: 'Clears all draw rounds and returns every won guest back onto the wheel. Guest list is preserved.',
            icon: 'warning',
            showCancelButton: true,
            confirmButtonColor: '#d97706',
            confirmButtonText: 'Reset All Rounds',
        });
        if (!res.isConfirmed) return;
        await resetAllRoundsAndWinners(scope);
        setHighlightedSliceIdx(null);
        setBigWinnerModalOpen(false);
        setRoundNameInput('Draw #1');
        setRoundNameTouched(false);
        await refreshData(true);
        emitIdleSignal();
        Swal.fire('Reset Complete', 'All guests are eligible on the wheel again.', 'success');
    };

    const handleDownloadWinners = () => {
        if (rounds.length === 0) {
            Swal.fire('No Draws Yet', 'Spin the wheel first before exporting winners.', 'info');
            return;
        }
        const rows: Array<Record<string, string | number>> = [];
        const sortedRounds = [...rounds].sort((a, b) => a.round_number - b.round_number);
        for (const r of sortedRounds) {
            for (const w of r.winners) {
                rows.push({
                    Round: r.round_number,
                    DrawName: r.round_name,
                    WinnerName: w.name,
                    Rule: r.remove_after_win ? 'Remove Winner' : 'Keep in Pool',
                    Time: new Date(r.created_at).toLocaleString(),
                });
            }
        }
        const ws = XLSX.utils.json_to_sheet(rows);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Draw Rounds');
        const dateTag = new Date().toISOString().slice(0, 10);
        const filePrefix = (config.title || 'lucky-draw').toLowerCase().replace(/[^a-z0-9]+/g, '-');
        XLSX.writeFile(wb, `${filePrefix}-winners-${dateTag}.xlsx`);
    };

    // Background Upload Handler
    const handleBgFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        e.target.value = '';
        setUploadingBg(true);
        try {
            const bgCssUrl = await uploadLuckyDrawBackground(file, scope);
            await patchConfig({ bg_image: bgCssUrl });
        } catch (err: any) {
            Swal.fire('Upload Failed', err?.message || 'Could not replace background image.', 'error');
        } finally {
            setUploadingBg(false);
        }
    };

    // QR Code Poster Helpers
    const qrCheckInUrl = `${originUrl}/public/lucky-draw/${scope}`;
    const handleCopyQrUrl = () => {
        navigator.clipboard.writeText(qrCheckInUrl);
        setCopiedQrLink(true);
        setTimeout(() => setCopiedQrLink(false), 1800);
    };

    const handleDownloadQrPng = async () => {
        const qrCanvas = document.getElementById('ld-qr-canvas') as HTMLCanvasElement | null;
        if (!qrCanvas) return;

        const out = document.createElement('canvas');
        out.width = 900;
        out.height = 1200;
        const ctx = out.getContext('2d');
        if (!ctx) return;

        const roundRectPath = (x: number, y: number, w: number, h: number, r: number) => {
            ctx.beginPath();
            ctx.moveTo(x + r, y);
            ctx.arcTo(x + w, y, x + w, y + h, r);
            ctx.arcTo(x + w, y + h, x, y + h, r);
            ctx.arcTo(x, y + h, x, y, r);
            ctx.arcTo(x, y, x + w, y, r);
            ctx.closePath();
        };

        const bgUrl = extractBgUrl(config.bg_image);
        let bgImg: HTMLImageElement | null = null;
        if (bgUrl) {
            try {
                bgImg = await new Promise<HTMLImageElement>((resolve, reject) => {
                    const img = new Image();
                    if (/^https?:\/\//i.test(bgUrl)) img.crossOrigin = 'anonymous';
                    img.onload = () => resolve(img);
                    img.onerror = reject;
                    img.src = bgUrl;
                });
            } catch {
                bgImg = null;
            }
        }

        if (bgImg) {
            const imgRatio = (bgImg.naturalWidth || 1) / (bgImg.naturalHeight || 1);
            if (imgRatio > 1.2) {
                // Seamless sky-to-meadow backdrop + edge-to-edge top artwork
                const baseGrad = ctx.createLinearGradient(0, 0, 0, out.height);
                baseGrad.addColorStop(0, '#dff4ff');
                baseGrad.addColorStop(0.32, '#bfeafa');
                baseGrad.addColorStop(0.46, '#23783d');
                baseGrad.addColorStop(0.75, '#175d32');
                baseGrad.addColorStop(1, '#0a3a24');
                ctx.fillStyle = baseGrad;
                ctx.fillRect(0, 0, out.width, out.height);

                const drawH = Math.round(out.width / imgRatio);
                ctx.drawImage(bgImg, 0, 0, out.width, drawH);

                // Smooth meadow feather at bottom edge of hero artwork
                const feather = ctx.createLinearGradient(0, Math.max(0, drawH - 70), 0, drawH);
                feather.addColorStop(0, 'rgba(35, 120, 61, 0)');
                feather.addColorStop(0.75, 'rgba(35, 120, 61, 0.88)');
                feather.addColorStop(1, '#23783d');
                ctx.fillStyle = feather;
                ctx.fillRect(0, Math.max(0, drawH - 70), out.width, 72);
            } else {
                // Portrait / square image cover fill
                const canvasRatio = out.width / out.height;
                let dw = out.width;
                let dh = out.height;
                let dx = 0;
                let dy = 0;
                if (imgRatio > canvasRatio) {
                    dw = out.height * imgRatio;
                    dx = (out.width - dw) / 2;
                } else {
                    dh = out.width / imgRatio;
                    dy = 0;
                }
                ctx.drawImage(bgImg, dx, dy, dw, dh);
                ctx.fillStyle = 'rgba(2, 44, 34, 0.25)';
                ctx.fillRect(0, 0, out.width, out.height);
            }

            // Sleek Frosted White Card with QR & Clean Guest CTA
            const cardX = 110;
            const cardW = 680;
            const cardY = imgRatio > 1.2 ? Math.min(520, Math.round(out.width / imgRatio) - 10) : 340;
            const cardH = Math.min(650, out.height - cardY - 48);

            ctx.save();
            ctx.shadowColor = 'rgba(6, 38, 48, 0.35)';
            ctx.shadowBlur = 40;
            ctx.shadowOffsetY = 16;
            roundRectPath(cardX, cardY, cardW, cardH, 34);
            ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
            ctx.fill();
            ctx.restore();

            ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
            ctx.lineWidth = 4;
            roundRectPath(cardX, cardY, cardW, cardH, 34);
            ctx.stroke();

            // Teal-Navy Card Header Band
            ctx.save();
            roundRectPath(cardX, cardY, cardW, 136, 34);
            ctx.clip();
            const hdrGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + 136);
            hdrGrad.addColorStop(0, '#0f766e');
            hdrGrad.addColorStop(0.5, '#0e7490');
            hdrGrad.addColorStop(1, '#1e3a8a');
            ctx.fillStyle = hdrGrad;
            ctx.fillRect(cardX, cardY, cardW, 136);
            ctx.restore();

            ctx.fillStyle = '#fde68a';
            ctx.font = 'bold 20px Inter, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('SCAN TO JOIN LUCKY DRAW', out.width / 2, cardY + 46);

            ctx.fillStyle = '#ffffff';
            ctx.font = '900 34px Inter, sans-serif';
            ctx.fillText(config.title || projectName || 'Lucky Draw', out.width / 2, cardY + 98, cardW - 64);

            // Crisp QR Code in Center of Card
            const qrSize = Math.min(340, cardH - 250);
            const qrX = (out.width - qrSize) / 2;
            const qrY = cardY + 165;
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(qrX - 16, qrY - 16, qrSize + 32, qrSize + 32);
            ctx.strokeStyle = '#cbd5e1';
            ctx.lineWidth = 2;
            ctx.strokeRect(qrX - 16, qrY - 16, qrSize + 32, qrSize + 32);
            ctx.drawImage(qrCanvas, qrX, qrY, qrSize, qrSize);

            ctx.fillStyle = '#0f172a';
            ctx.font = 'bold 22px Inter, sans-serif';
            ctx.fillText('Scan QR & Key In Your Full Name', out.width / 2, qrY + qrSize + 52, cardW - 60);

            ctx.fillStyle = '#0e7490';
            ctx.font = '600 15px monospace';
            ctx.fillText(qrCheckInUrl, out.width / 2, qrY + qrSize + 84, cardW - 60);
        } else {
            // Classic gradient fallback poster
            const grad = ctx.createLinearGradient(0, 0, 0, out.height);
            grad.addColorStop(0, '#064e3b');
            grad.addColorStop(1, '#022c22');
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, out.width, out.height);

            ctx.strokeStyle = '#fcd34d';
            ctx.lineWidth = 8;
            ctx.strokeRect(28, 28, out.width - 56, out.height - 56);

            ctx.fillStyle = '#fde68a';
            ctx.font = 'bold 26px Inter, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('SCAN TO JOIN LUCKY DRAW', out.width / 2, 110);

            ctx.fillStyle = '#ffffff';
            ctx.font = '900 44px Inter, sans-serif';
            ctx.fillText(config.title || projectName || 'Lucky Draw', out.width / 2, 175, 780);

            ctx.fillStyle = '#ffffff';
            ctx.fillRect(200, 250, 500, 500);
            ctx.drawImage(qrCanvas, 230, 280, 440, 440);

            ctx.fillStyle = '#d1fae5';
            ctx.font = '600 24px Inter, sans-serif';
            ctx.fillText('Scan QR Code & Enter Full Name to enter the wheel', out.width / 2, 835, 780);

            ctx.fillStyle = '#fcd34d';
            ctx.font = 'bold 20px monospace';
            ctx.fillText(qrCheckInUrl, out.width / 2, 910, 800);
        }

        const a = document.createElement('a');
        a.download = `lucky-draw-qr-${scope}.png`;
        a.href = out.toDataURL('image/png');
        a.click();
    };

    const totalWinnersCount = useMemo(
        () => rounds.reduce((sum, r) => sum + r.winners.length, 0),
        [rounds]
    );

    const parsedImportCount = useMemo(() => parseMasterRosterText(importText).length, [importText]);

    if (loading) {
        return (
            <div className="fixed inset-0 z-50 bg-emerald-950 flex flex-col items-center justify-center text-amber-200 gap-3">
                <i className="fa-solid fa-circle-notch fa-spin text-3xl text-amber-400" />
                <p className="text-sm font-bold tracking-widest uppercase">Loading Lucky Draw Studio...</p>
            </div>
        );
    }

    return (
        <div
            className="fixed inset-0 z-20 w-screen h-screen overflow-hidden font-sans transition-all duration-500 ease-in-out"
            style={{
                background: config.bg_image?.startsWith('url(') ? undefined : config.bg_image || EMERALD_VELVET_BG,
                backgroundImage: config.bg_image?.startsWith('url(') ? config.bg_image : undefined,
                backgroundSize: 'cover',
                backgroundPosition: 'center',
            }}
        >
            {/* Optional Backdrop Overlay */}
            <div
                className="fixed inset-0 pointer-events-none z-0 transition-colors duration-300"
                style={{
                    backgroundColor:
                        config.mask_color === 'white'
                            ? `rgba(255, 255, 255, ${(config.mask_opacity || 0) / 100})`
                            : `rgba(0, 0, 0, ${(config.mask_opacity || 0) / 100})`,
                }}
            />

            {/* TOP-LEFT NAV + STATUS + QR CHECK-IN */}
            <div className="fixed top-4 left-4 z-[60] flex flex-wrap items-center gap-2">
                <Link
                    href={backHref}
                    title={scope === 'home' ? 'Back to Dashboard' : 'Back to Event'}
                    className="bg-emerald-950/85 hover:bg-emerald-900 backdrop-blur-md border border-amber-300/45 text-amber-100 w-10 h-10 rounded-full flex items-center justify-center shadow-lg transition transform hover:scale-105"
                >
                    <i className="fa-solid fa-arrow-left" />
                </Link>

                <button
                    type="button"
                    onClick={() => {
                        setLeftTab('wheel');
                        setMobileDrawer(mobileDrawer === 'left' ? 'none' : 'left');
                    }}
                    className="flex items-center gap-2 text-amber-50 bg-emerald-950/85 border border-amber-300/45 px-3.5 py-2 rounded-full backdrop-blur-md shadow-lg text-xs font-bold hover:bg-emerald-900 transition"
                >
                    <span
                        className={`w-2.5 h-2.5 rounded-full inline-block ${dbStatus === 'online'
                            ? 'bg-emerald-400 animate-pulse shadow-[0_0_8px_#34d399]'
                            : 'bg-rose-400'
                            }`}
                    />
                    <span className="text-amber-300 font-black">{wheelEntries.length}</span>
                    <span>In Wheel</span>
                </button>

                {filterBadgeCount > 0 && (
                    <button
                        type="button"
                        onClick={() => {
                            setLeftTab('pending');
                            setMobileDrawer('left');
                        }}
                        className="flex items-center gap-1.5 bg-amber-500 hover:bg-amber-400 text-emerald-950 px-3.5 py-2 rounded-full shadow-lg text-xs font-black animate-pulse transition"
                    >
                        <i className="fa-solid fa-filter" />
                        {filterBadgeCount} Filter Review
                    </button>
                )}
            </div>

            {/* TOP-RIGHT CONTROLS */}
            <div className="fixed top-4 right-4 z-[60] flex items-center gap-2">
                <Link
                    href={scope === 'home' ? '/apps/lucky-draw/display' : `/projects/${scope}/lucky-draw/display`}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Open Clean Stage LED Display in New Window"
                    className="flex items-center gap-1.5 bg-gradient-to-r from-amber-300 to-amber-400 hover:from-amber-200 hover:to-amber-300 text-emerald-950 border border-amber-200 px-3.5 py-2 rounded-full shadow-lg text-xs font-black transition"
                >
                    <i className="fa-solid fa-tv" />
                    <span className="hidden sm:inline">Stage Display</span>
                </Link>
                <button
                    type="button"
                    onClick={() => setQrModalOpen(true)}
                    className="flex items-center gap-1.5 bg-white/92 hover:bg-white text-emerald-950 border border-amber-300 px-3.5 py-2 rounded-full shadow-lg text-xs font-black transition"
                >
                    <i className="fa-solid fa-qrcode text-emerald-700" />
                    <span className="hidden sm:inline">QR Check-In</span>
                </button>
                <button
                    type="button"
                    onClick={() => setMobileDrawer(mobileDrawer === 'winners' ? 'none' : 'winners')}
                    className="lg:hidden bg-emerald-950/85 border border-amber-300/45 text-amber-100 px-3 py-2 rounded-full text-xs font-bold backdrop-blur-md shadow-lg"
                >
                    <i className="fa-solid fa-trophy text-amber-300 mr-1" /> ({totalWinnersCount})
                </button>
                <button
                    type="button"
                    onClick={toggleFullscreen}
                    title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
                    className="w-10 h-10 bg-emerald-950/85 hover:bg-emerald-900 backdrop-blur-md text-amber-100 rounded-full shadow-lg border border-amber-300/45 transition flex items-center justify-center"
                >
                    <i className={`fa-solid ${isFullscreen ? 'fa-compress' : 'fa-expand'}`} />
                </button>
                <button
                    type="button"
                    onClick={() => setIsMuted(!isMuted)}
                    title={isMuted ? 'Unmute Sound' : 'Mute Sound'}
                    className="w-10 h-10 bg-emerald-950/85 hover:bg-emerald-900 backdrop-blur-md text-amber-100 rounded-full shadow-lg border border-amber-300/45 transition flex items-center justify-center"
                >
                    <i className={`fa-solid ${isMuted ? 'fa-volume-xmark text-rose-400' : 'fa-volume-high'}`} />
                </button>
                <button
                    type="button"
                    onClick={() => setSettingsOpen(!settingsOpen)}
                    title="Cloud Settings"
                    className="w-10 h-10 bg-emerald-950/85 hover:bg-emerald-900 backdrop-blur-md text-amber-100 rounded-full shadow-lg border border-amber-300/45 transition flex items-center justify-center"
                >
                    <i className="fa-solid fa-gear" />
                </button>
            </div>

            {/* MAIN CONTENT STAGE */}
            <div className="relative z-10 h-screen w-full flex flex-col items-center pointer-events-auto">
                {/* Stage Title Banner */}
                {config.title.trim().length > 0 && (
                    <div
                        id="topTitleContainer"
                        className="w-full flex justify-center px-16 z-20 transition-all duration-150"
                        style={{ paddingTop: `${config.title_pos ?? 18}px` }}
                    >
                        <button
                            type="button"
                            onClick={() => setSettingsOpen(true)}
                            title="Click to edit title in Cloud Settings"
                            className="px-7 py-1.5 rounded-full bg-emerald-950/82 hover:bg-emerald-950/95 border border-amber-300/55 backdrop-blur-md shadow-xl transition cursor-pointer"
                        >
                            <h1
                                className="font-black tracking-wide text-center leading-tight"
                                style={{ fontSize: `${config.title_size ?? 34}px`, color: config.title_color || '#fef3c7' }}
                            >
                                {config.title}
                            </h1>
                        </button>
                    </div>
                )}

                <div className="flex-1 w-full flex items-center justify-center relative px-4">
                    {/* LEFT SIDEBAR: Wheel Pool / Pending Approval Filter / Master List */}
                    <aside
                        className={`${mobileDrawer === 'left'
                            ? 'flex fixed left-4 right-4 top-20 bottom-5 z-50 lg:right-auto lg:w-72'
                            : 'hidden lg:flex lg:fixed lg:left-5 lg:top-20 lg:bottom-5 lg:w-72'
                            } flex-col bg-white/92 backdrop-blur-md border border-amber-300/70 shadow-2xl rounded-2xl p-3 pointer-events-auto`}
                    >
                        {/* 3-Tab Switcher */}
                        <div className="grid grid-cols-3 gap-1 bg-emerald-950/8 p-1 rounded-xl mb-2.5">
                            <button
                                type="button"
                                onClick={() => setLeftTab('wheel')}
                                className={`py-1.5 rounded-lg text-[11px] font-black transition ${leftTab === 'wheel'
                                    ? 'bg-emerald-900 text-amber-200 shadow-xs'
                                    : 'text-emerald-950/70 hover:text-emerald-950'
                                    }`}
                            >
                                Approved ({wheelEntries.length})
                            </button>
                            <button
                                type="button"
                                onClick={() => setLeftTab('pending')}
                                className={`py-1.5 rounded-lg text-[11px] font-black transition relative ${leftTab === 'pending'
                                    ? 'bg-amber-500 text-emerald-950 shadow-xs'
                                    : filterBadgeCount > 0
                                        ? 'text-amber-700 bg-amber-100 hover:bg-amber-200'
                                        : 'text-emerald-950/70 hover:text-emerald-950'
                                    }`}
                            >
                                Filter ({filterBadgeCount})
                            </button>
                            <button
                                type="button"
                                onClick={() => setLeftTab('master')}
                                className={`py-1.5 rounded-lg text-[11px] font-black transition ${leftTab === 'master'
                                    ? 'bg-emerald-900 text-amber-200 shadow-xs'
                                    : 'text-emerald-950/70 hover:text-emerald-950'
                                    }`}
                            >
                                Master ({masterList.length})
                            </button>
                        </div>

                        {/* TAB 1: APPROVED LUCKY DRAW NAME LIST (+ / DELETE) */}
                        {leftTab === 'wheel' && (
                            <>
                                <form onSubmit={handleQuickAddWheelGuest} className="flex gap-1.5 mb-2">
                                    <input
                                        type="text"
                                        value={quickAddName}
                                        onChange={(e) => setQuickAddName(e.target.value)}
                                        placeholder="Add participant..."
                                        className="flex-1 min-w-0 text-xs bg-white border border-emerald-200 rounded-lg px-2.5 py-1.5 text-gray-800 placeholder-gray-400 outline-none focus:ring-2 focus:ring-emerald-500"
                                    />
                                    <button
                                        type="submit"
                                        disabled={addingGuest || !quickAddName.trim() || isSpinning}
                                        className="bg-emerald-800 hover:bg-emerald-700 disabled:opacity-45 text-amber-100 text-xs font-black px-2.5 py-1.5 rounded-lg transition shrink-0"
                                    >
                                        <i className="fa-solid fa-plus" /> Add
                                    </button>
                                </form>

                                <div className="relative mb-2">
                                    <i className="fa-solid fa-magnifying-glass text-[10px] text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                                    <input
                                        type="text"
                                        value={searchQuery}
                                        onChange={(e) => setSearchQuery(e.target.value)}
                                        placeholder="Search approved list..."
                                        className="w-full text-[11px] bg-white border border-gray-200 rounded-lg pl-7 pr-2.5 py-1 text-gray-700 outline-none"
                                    />
                                </div>

                                {wheelEntries.length > 0 && (
                                    <div className="flex items-center justify-between gap-1.5 bg-emerald-50/90 border border-emerald-200/80 rounded-lg px-2 py-1.5 mb-2">
                                        <label className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-950 cursor-pointer select-none">
                                            <input
                                                type="checkbox"
                                                checked={allVisibleSelected}
                                                disabled={isSpinning || deletingBulk || visibleApprovedIds.length === 0}
                                                onChange={toggleSelectAllVisibleApproved}
                                                className="rounded accent-rose-600 w-3.5 h-3.5"
                                            />
                                            <span>Select All</span>
                                        </label>

                                        {selectedApprovedIds.length > 0 ? (
                                            <button
                                                type="button"
                                                onClick={handleDeleteSelectedApproved}
                                                disabled={isSpinning || deletingBulk}
                                                className="bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-[10px] font-black px-2.5 py-1 rounded-md transition flex items-center gap-1 shadow-xs"
                                            >
                                                <i className="fa-solid fa-trash-can" />
                                                Delete ({selectedApprovedIds.length})
                                            </button>
                                        ) : (
                                            <button
                                                type="button"
                                                onClick={handleDeleteAllApproved}
                                                disabled={isSpinning || deletingBulk || visibleApprovedIds.length === 0}
                                                className="text-rose-600 hover:bg-rose-100 disabled:opacity-45 text-[10px] font-black px-2 py-1 rounded-md transition flex items-center gap-1"
                                            >
                                                <i className="fa-solid fa-trash-can" />
                                                {searchQuery.trim()
                                                    ? `Delete (${filteredWheelEntries.length})`
                                                    : 'Delete All'}
                                            </button>
                                        )}
                                    </div>
                                )}

                                <div className="flex-1 overflow-y-auto space-y-1 pr-1">
                                    {filteredWheelEntries.length === 0 ? (
                                        <div className="text-center text-xs text-gray-400 py-8 px-2">
                                            No approved guests on the wheel. Add manually, scan QR, or push from Master List.
                                        </div>
                                    ) : (
                                        filteredWheelEntries.map((p, idx) => {
                                            const isChecked = selectedApprovedIds.includes(p.id);
                                            return (
                                                <div
                                                    key={p.id}
                                                    className={`group px-2 py-1.5 rounded-lg border flex items-center justify-between gap-2 shadow-xs transition ${
                                                        isChecked
                                                            ? 'bg-rose-50/90 border-rose-300'
                                                            : 'bg-white hover:bg-emerald-50/70 border-amber-200/60'
                                                    }`}
                                                >
                                                    <div className="min-w-0 flex items-center gap-1.5">
                                                        <input
                                                            type="checkbox"
                                                            checked={isChecked}
                                                            disabled={isSpinning || deletingBulk}
                                                            onChange={() => toggleApprovedSelect(p.id)}
                                                            aria-label={`Select ${p.name}`}
                                                            className="rounded accent-rose-600 w-3.5 h-3.5 shrink-0 cursor-pointer"
                                                        />
                                                        <span className="text-[10px] font-bold text-emerald-700/70 w-5 shrink-0">
                                                            {idx + 1}.
                                                        </span>
                                                        <span className="text-xs font-semibold text-emerald-950 truncate" title={p.name}>
                                                            {p.name}
                                                        </span>
                                                        {p.source === 'qr' && (
                                                            <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 shrink-0">
                                                                QR
                                                            </span>
                                                        )}
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleRemoveWheelGuest(p)}
                                                        disabled={isSpinning || busyRowId === p.id || deletingBulk}
                                                        title={`Delete ${p.name}`}
                                                        aria-label={`Delete ${p.name}`}
                                                        className="text-gray-400 hover:text-rose-600 hover:bg-rose-100 w-6 h-6 rounded-md flex items-center justify-center text-xs transition shrink-0"
                                                    >
                                                        <i className="fa-solid fa-trash-can" />
                                                    </button>
                                                </div>
                                            );
                                        })
                                    )}
                                </div>
                            </>
                        )}

                        {/* TAB 2: PENDING QR FILTER QUEUE */}
                        {leftTab === 'pending' && (
                            <>
                                <div className="mb-2 p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] space-y-1.5">
                                    <label className="flex items-center gap-2 cursor-pointer font-bold text-amber-950">
                                        <input
                                            type="checkbox"
                                            checked={config.rule_filter_master_list}
                                            onChange={(e) => patchConfig({ rule_filter_master_list: e.target.checked })}
                                            className="rounded accent-emerald-700 w-3.5 h-3.5"
                                        />
                                        Require Master List Check
                                    </label>
                                    <p className="text-[10px] text-amber-800/80 leading-snug">
                                        {config.rule_filter_master_list
                                            ? 'ON: QR guests matching Master List auto-enter wheel; unmatched wait below for approval.'
                                            : 'OFF: All QR check-ins enter the official wheel directly without approval.'}
                                    </p>
                                </div>

                                {pendingEntries.length > 0 && (
                                    <button
                                        type="button"
                                        onClick={handleApproveAllPending}
                                        className="w-full mb-2 bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-black py-1.5 rounded-lg transition shadow-xs"
                                    >
                                        <i className="fa-solid fa-check-double mr-1" /> Approve All ({pendingEntries.length})
                                    </button>
                                )}

                                <div className="flex-1 overflow-y-auto space-y-2 pr-1">
                                    {/* Same Names Already in Wheel (Pulled Out to Filter) */}
                                    {duplicateWheelGroups.length > 0 && (
                                        <div className="bg-rose-50 border border-rose-300 rounded-xl p-2 space-y-1.5">
                                            <div className="flex items-center justify-between text-[11px] font-black text-rose-900">
                                                <span>
                                                    <i className="fa-solid fa-copy mr-1" />
                                                    Same Name in Wheel ({duplicateWheelGroups.length})
                                                </span>
                                            </div>
                                            {duplicateWheelGroups.map((grp) => (
                                                <div
                                                    key={grp.norm}
                                                    className="bg-white rounded-lg p-2 border border-rose-200 space-y-1"
                                                >
                                                    <div className="flex items-center justify-between gap-2">
                                                        <span className="text-xs font-black text-gray-900 truncate">
                                                            {grp.items[0]?.name} ({grp.items.length}×)
                                                        </span>
                                                        <button
                                                            type="button"
                                                            onClick={async () => {
                                                                await deleteLuckyDrawEntries(grp.items.slice(1).map((x) => x.id));
                                                                await refreshData(true);
                                                                broadcastRefresh();
                                                            }}
                                                            className="bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-bold px-2 py-0.5 rounded shrink-0"
                                                        >
                                                            Keep 1st Only
                                                        </button>
                                                    </div>
                                                    {grp.items.map((item, idx) => (
                                                        <div
                                                            key={item.id}
                                                            className="flex items-center justify-between text-[10px] text-gray-600 pl-1"
                                                        >
                                                            <span>
                                                                #{idx + 1} • {item.source.toUpperCase()} • {new Date(item.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                                            </span>
                                                            <button
                                                                type="button"
                                                                onClick={() => handleRemoveWheelGuest(item)}
                                                                className="text-rose-600 hover:underline font-bold"
                                                            >
                                                                Remove
                                                            </button>
                                                        </div>
                                                    ))}
                                                </div>
                                            ))}
                                        </div>
                                    )}

                                    {filteredPendingEntries.length === 0 && duplicateWheelGroups.length === 0 ? (
                                        <div className="text-center text-xs text-gray-400 py-8 px-2">
                                            No pending or duplicate names to review.
                                        </div>
                                    ) : (
                                        filteredPendingEntries.map((p) => {
                                            const isDup = p.flag_reason === 'duplicate_name';
                                            return (
                                                <div
                                                    key={p.id}
                                                    className={`p-2 rounded-xl border space-y-1.5 shadow-xs ${isDup
                                                        ? 'bg-rose-50/85 border-rose-300'
                                                        : 'bg-amber-50/70 border-amber-300/70'
                                                        }`}
                                                >
                                                    <div className="flex items-start justify-between gap-2">
                                                        <div className="min-w-0">
                                                            <div className="flex items-center gap-1.5 flex-wrap">
                                                                <span className="text-xs font-bold text-gray-900 truncate">{p.name}</span>
                                                                {isDup ? (
                                                                    <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-rose-600 text-white uppercase">
                                                                        Duplicate Name
                                                                    </span>
                                                                ) : (
                                                                    <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-amber-400 text-emerald-950 uppercase">
                                                                        Unlisted QR
                                                                    </span>
                                                                )}
                                                            </div>
                                                            <div className="text-[10px] text-gray-600 font-medium mt-0.5">
                                                                {isDup && p.duplicate_of
                                                                    ? `Same as existing "${p.duplicate_of}" • `
                                                                    : 'QR Check-In • '}
                                                                {new Date(p.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                                            </div>
                                                        </div>
                                                    </div>
                                                    <div className="flex items-center gap-1">
                                                        <button
                                                            type="button"
                                                            disabled={busyRowId === p.id}
                                                            onClick={() => handleApprovePending(p, false)}
                                                            className="flex-1 bg-emerald-700 hover:bg-emerald-600 text-white text-[10px] font-black py-1 rounded-md transition"
                                                        >
                                                            ✓ Approve
                                                        </button>
                                                        {!isDup && (
                                                            <button
                                                                type="button"
                                                                disabled={busyRowId === p.id}
                                                                onClick={() => handleApprovePending(p, true)}
                                                                title="Approve and also save into Master List"
                                                                className="bg-amber-200 hover:bg-amber-300 text-amber-950 text-[10px] font-bold px-2 py-1 rounded-md transition"
                                                            >
                                                                ★ +List
                                                            </button>
                                                        )}
                                                        <button
                                                            type="button"
                                                            disabled={busyRowId === p.id}
                                                            onClick={() => handleRejectPending(p)}
                                                            title="Reject"
                                                            className="bg-rose-100 hover:bg-rose-200 text-rose-700 text-[10px] font-bold px-2 py-1 rounded-md transition"
                                                        >
                                                            ✕
                                                        </button>
                                                    </div>
                                                </div>
                                            );
                                        })
                                    )}
                                </div>
                            </>
                        )}

                        {/* TAB 3: EVENT PRE-REGISTERED MASTER LIST */}
                        {leftTab === 'master' && (
                            <>
                                <div className="flex gap-1.5 mb-2">
                                    <button
                                        type="button"
                                        onClick={() => setImportModalOpen(true)}
                                        className="flex-1 bg-emerald-800 hover:bg-emerald-700 text-amber-100 text-[11px] font-black py-1.5 px-2.5 rounded-lg transition flex items-center justify-center gap-1"
                                    >
                                        <i className="fa-solid fa-file-import" /> Paste / Import
                                    </button>
                                    <button
                                        type="button"
                                        onClick={handlePushMasterToWheel}
                                        title="Send all Master List names straight to wheel"
                                        className="bg-amber-500 hover:bg-amber-400 text-emerald-950 text-[11px] font-black py-1.5 px-2.5 rounded-lg transition"
                                    >
                                        → Wheel
                                    </button>
                                </div>

                                <form onSubmit={handleAddSingleMaster} className="flex gap-1.5 mb-2">
                                    <input
                                        type="text"
                                        value={newMasterSingle}
                                        onChange={(e) => setNewMasterSingle(e.target.value)}
                                        placeholder="Add name to Master List..."
                                        className="flex-1 min-w-0 text-xs bg-white border border-gray-200 rounded-lg px-2.5 py-1.5 text-gray-800 outline-none"
                                    />
                                    <button
                                        type="submit"
                                        disabled={!newMasterSingle.trim()}
                                        className="bg-gray-800 hover:bg-gray-700 disabled:opacity-40 text-white text-xs font-bold px-2.5 rounded-lg"
                                    >
                                        +
                                    </button>
                                </form>

                                <div className="relative mb-2">
                                    <i className="fa-solid fa-magnifying-glass text-[10px] text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                                    <input
                                        type="text"
                                        value={searchQuery}
                                        onChange={(e) => setSearchQuery(e.target.value)}
                                        placeholder="Search Master List..."
                                        className="w-full text-[11px] bg-white border border-gray-200 rounded-lg pl-7 pr-2.5 py-1 text-gray-700 outline-none"
                                    />
                                </div>

                                <div className="flex-1 overflow-y-auto space-y-1 pr-1">
                                    {filteredMasterList.length === 0 ? (
                                        <div className="text-center text-xs text-gray-400 py-8 px-2">
                                            Import your pre-registered guest list here for automatic QR calibration.
                                        </div>
                                    ) : (
                                        filteredMasterList.map((name, idx) => (
                                            <div
                                                key={`${name}-${idx}`}
                                                className="bg-white px-2.5 py-1.5 rounded-lg border border-gray-200 flex items-center justify-between gap-2 text-xs"
                                            >
                                                <span className="truncate font-medium text-gray-800">
                                                    <span className="text-[10px] text-gray-400 mr-1.5">{idx + 1}.</span>
                                                    {name}
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={() => handleRemoveMasterItem(name)}
                                                    className="text-gray-300 hover:text-rose-600 text-xs px-1"
                                                >
                                                    <i className="fa-solid fa-xmark" />
                                                </button>
                                            </div>
                                        ))
                                    )}
                                </div>

                                {masterList.length > 0 && (
                                    <button
                                        type="button"
                                        onClick={async () => {
                                            const r = await Swal.fire({
                                                title: 'Clear Master List?',
                                                text: 'Removes all names from the verification Master List (does not delete active wheel guests).',
                                                icon: 'warning',
                                                showCancelButton: true,
                                                confirmButtonText: 'Clear',
                                            });
                                            if (r.isConfirmed) await patchConfig({ master_list: [] });
                                        }}
                                        className="mt-2 text-[11px] text-rose-600 hover:underline font-bold text-center"
                                    >
                                        Clear Master List ({masterList.length})
                                    </button>
                                )}
                            </>
                        )}
                    </aside>

                    {/* CENTER WHEEL STAGE */}
                    <div className="flex flex-col items-center justify-center relative -mt-2">
                        <div className="w-[min(62vh,545px)] h-[min(62vh,545px)] relative flex items-center justify-center">
                            {/* Animated Top Pointer Arrow */}
                            <div
                                className={`absolute top-0 left-1/2 -translate-x-1/2 -translate-y-4 z-30 drop-shadow-[0_6px_12px_rgba(0,0,0,0.45)] pointer-events-none flex flex-col items-center transition-transform duration-75 ${pointerBounce ? '-rotate-12 scale-105' : 'rotate-0'
                                    }`}
                            >
                                <div className="w-5 h-5 rounded-full bg-amber-300 border-2 border-emerald-950 -mb-2 shadow" />
                                <div className="w-0 h-0 border-l-[17px] border-l-transparent border-r-[17px] border-r-transparent border-t-[40px] border-t-rose-700" />
                            </div>

                            {/* Golden Halo Wheel Container */}
                            <div
                                ref={wheelContainerRef}
                                className="w-full h-full rounded-full p-2.5 bg-gradient-to-br from-amber-200 via-amber-400 to-amber-200 shadow-[0_24px_65px_rgba(20,45,35,0.48)] relative flex items-center justify-center"
                            >
                                <div className="w-full h-full rounded-full bg-emerald-950 overflow-hidden flex items-center justify-center relative">
                                    <canvas ref={wheelCanvasRef} className="block" />
                                </div>
                                {/* Center Hub Cap */}
                                <div className="absolute w-14 h-14 rounded-full bg-gradient-to-br from-emerald-900 to-emerald-950 border-2 border-amber-300 shadow-[0_0_20px_rgba(0,0,0,0.5)] flex items-center justify-center pointer-events-none">
                                    <span className="text-[10px] font-black tracking-widest text-amber-200 uppercase">
                                        {scope === 'home' ? 'ZTO' : 'DRAW'}
                                    </span>
                                </div>
                            </div>
                        </div>

                        {/* PRE-SPIN ROUND NAME + SPIN CONTROL DOCK */}
                        <div className="mt-3 flex flex-col items-center gap-2 z-30">
                            <div className="flex flex-wrap items-center justify-center gap-2.5">
                                <div className="bg-white/95 backdrop-blur-md rounded-full pl-3.5 pr-2 py-1.5 shadow-lg border border-amber-300 flex items-center gap-2">
                                    <span className="text-[11px] font-black uppercase tracking-wider text-emerald-900">
                                        Draw Name:
                                    </span>
                                    <input
                                        type="text"
                                        value={roundNameInput}
                                        disabled={isSpinning}
                                        onChange={(e) => {
                                            setRoundNameTouched(true);
                                            setRoundNameInput(e.target.value);
                                        }}
                                        placeholder={`Draw #${rounds.length + 1} (e.g. Grand Prize)`}
                                        className="w-40 sm:w-48 text-xs font-bold text-gray-900 bg-transparent outline-none placeholder-gray-400"
                                    />
                                </div>

                                <button
                                    type="button"
                                    onClick={startSpin}
                                    disabled={isSpinning}
                                    className="cursor-pointer bg-gradient-to-r from-emerald-900 via-emerald-800 to-teal-900 hover:from-emerald-800 hover:to-teal-800 text-amber-200 text-2xl sm:text-3xl font-black px-9 py-2 rounded-full shadow-[0_12px_30px_rgba(6,78,59,0.5)] hover:scale-105 active:scale-95 transition-all flex items-center gap-2 border-2 border-amber-300/85 disabled:opacity-75 tracking-wider"
                                >
                                    <i className="fa-solid fa-crown text-amber-300 text-lg" />
                                    {isSpinning ? 'SPINNING...' : 'SPIN'}
                                </button>
                            </div>

                            {/* Quick Rule Status Pill */}
                            <button
                                type="button"
                                onClick={() => setSettingsOpen(true)}
                                className="bg-emerald-950/80 hover:bg-emerald-950 text-amber-100 backdrop-blur-md rounded-full px-4 py-1 shadow border border-amber-300/40 flex flex-wrap items-center justify-center gap-2 text-[11px] font-bold transition"
                            >
                                <span>
                                    Winners/Spin: <strong className="text-amber-300">{config.draw_count}</strong>
                                </span>
                                <span className="text-amber-400/60">•</span>
                                <span>{Math.round((config.spin_duration_ms || 8000) / 1000)}s</span>
                                <span className="text-amber-400/60">•</span>
                                <span>{config.rule_remove_winner ? 'No Repeat' : 'Repeat Allowed'}</span>
                                <span className="text-amber-400/60">•</span>
                                <span>QR Filter: {config.rule_filter_master_list ? 'ON' : 'OFF'}</span>
                            </button>
                        </div>
                    </div>

                    {/* RIGHT SIDEBAR: PER-SPIN NAMED ROUNDS & WINNERS */}
                    <aside
                        className={`${mobileDrawer === 'winners'
                            ? 'flex fixed left-4 right-4 top-20 bottom-5 z-50 lg:left-auto lg:w-72'
                            : 'hidden lg:flex lg:fixed lg:right-5 lg:top-20 lg:bottom-5 lg:w-72'
                            } flex-col bg-white/92 backdrop-blur-md border border-amber-300/70 shadow-2xl rounded-2xl p-3 pointer-events-auto`}
                    >
                        <div className="flex justify-between items-center pb-2 mb-2 border-b border-amber-200/80">
                            <h3 className="font-black text-emerald-950 text-xs uppercase tracking-wider flex items-center gap-1.5">
                                <i className="fa-solid fa-trophy text-amber-600" />
                                Rounds ({rounds.length})
                            </h3>
                            <button
                                type="button"
                                onClick={handleDownloadWinners}
                                className="text-xs text-emerald-800 hover:bg-emerald-50 font-bold px-2.5 py-1 rounded-lg border border-emerald-200 transition flex items-center gap-1"
                            >
                                <i className="fa-solid fa-download" /> Save
                            </button>
                        </div>

                        <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
                            {rounds.length === 0 ? (
                                <div className="h-full flex flex-col items-center justify-center text-center text-xs text-emerald-900/55 px-3">
                                    <i className="fa-solid fa-champagne-glasses text-2xl text-amber-500/60 mb-2" />
                                    Name your draw round above SPIN and spin to record winners per round!
                                </div>
                            ) : (
                                rounds.map((round) => (
                                    <div
                                        key={round.id}
                                        className="bg-white rounded-xl border border-amber-300/75 shadow-xs overflow-hidden"
                                    >
                                        <div className="px-2.5 py-1.5 bg-emerald-950/5 border-b border-amber-200/60 flex items-center justify-between gap-2">
                                            <div className="min-w-0">
                                                <div className="text-xs font-black text-emerald-950 truncate">
                                                    {round.round_name}
                                                </div>
                                                <div className="text-[10px] text-amber-700 font-semibold">
                                                    #{round.round_number} • {new Date(round.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                                </div>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => handleUndoEntireRound(round)}
                                                title="Undo whole round"
                                                className="text-gray-400 hover:text-rose-600 text-xs px-1 transition shrink-0"
                                            >
                                                <i className="fa-solid fa-rotate-left" />
                                            </button>
                                        </div>
                                        <div className="p-2 space-y-1">
                                            {round.winners.map((w) => (
                                                <div
                                                    key={w.entry_id}
                                                    className="flex items-center justify-between gap-2 text-xs font-bold text-gray-800 px-1.5 py-0.5 rounded hover:bg-amber-50"
                                                >
                                                    <span className="truncate">{w.name}</span>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleUndoSingleWinner(round, w.entry_id, w.name)}
                                                        title="Return guest to wheel"
                                                        className="text-gray-300 hover:text-rose-600 text-[11px] shrink-0"
                                                    >
                                                        <i className="fa-solid fa-xmark" />
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                    </aside>
                </div>
            </div>

            {/* FULL-STAGE ANIMATED WINNER REVEAL PAGE (NO TICKET CODE!) */}
            <div
                aria-hidden={!bigWinnerModalOpen}
                className={`fixed inset-0 z-[100] flex items-center justify-center bg-black/82 backdrop-blur-md transition-all duration-500 ${bigWinnerModalOpen ? 'visible opacity-100 pointer-events-auto' : 'invisible opacity-0 pointer-events-none'
                    }`}
            >
                <div
                    className={`w-[92%] max-w-4xl max-h-[88vh] rounded-3xl border-4 border-amber-300 flex flex-col relative overflow-hidden transition-all duration-700 ${bigWinnerModalOpen ? 'scale-100 translate-y-0 opacity-100' : 'scale-75 translate-y-8 opacity-0'
                        } bg-gradient-to-br from-emerald-950 via-emerald-900 to-teal-950 shadow-[0_30px_100px_rgba(245,158,11,0.35)]`}
                >
                    <div
                        className="absolute -inset-24 opacity-20 pointer-events-none animate-[spin_28s_linear_infinite]"
                        style={{
                            background:
                                'repeating-conic-gradient(from 0deg, rgba(251,191,36,0.4) 0deg 10deg, transparent 10deg 20deg)',
                        }}
                    />

                    <div className="text-center pt-10 pb-3 px-6 z-10">
                        <div className="inline-flex items-center gap-2 bg-amber-400/20 border border-amber-300/60 text-amber-200 text-xs sm:text-sm font-black uppercase tracking-[0.22em] px-5 py-1.5 rounded-full mb-4 animate-bounce">
                            <i className="fa-solid fa-crown text-amber-300" />
                            {bigWinnerRoundName || 'Official Winner Reveal'}
                        </div>
                        <p className="text-amber-100/80 text-xs sm:text-sm font-bold uppercase tracking-[0.22em] mb-1">
                            {config.title || projectName || 'Lucky Draw'}
                        </p>
                        <h2
                            className="text-amber-300 font-black text-4xl sm:text-5xl md:text-6xl uppercase tracking-widest drop-shadow-xl"
                            style={{ textShadow: '0 4px 18px rgba(0,0,0,0.65)' }}
                        >
                            Congratulations
                        </h2>
                    </div>

                    <div className="flex-1 overflow-y-auto px-6 py-5 z-10 text-center flex flex-col items-center justify-center gap-4">
                        {bigWinnerNames.map((name, i) => (
                            <div
                                key={i}
                                className="bg-gradient-to-r from-emerald-950/75 via-emerald-900/80 to-emerald-950/75 backdrop-blur-md text-white font-black text-3xl sm:text-5xl md:text-6xl py-7 px-10 rounded-2xl border-2 border-amber-300 shadow-[0_0_45px_rgba(251,191,36,0.32)] w-full max-w-3xl"
                                style={{ textShadow: '0 3px 14px rgba(0,0,0,0.6)' }}
                            >
                                <div>{name}</div>
                            </div>
                        ))}
                    </div>

                    <div className="pb-8 pt-4 flex items-center justify-center gap-4 z-10">
                        <button
                            type="button"
                            onClick={() => {
                                setBigWinnerModalOpen(false);
                                emitIdleSignal();
                            }}
                            className="bg-gradient-to-r from-amber-300 to-amber-500 hover:from-amber-200 hover:to-amber-400 text-emerald-950 text-lg sm:text-xl font-black px-10 py-3 rounded-full shadow-xl hover:scale-105 transition transform border-b-4 border-amber-700"
                        >
                            Back to Wheel
                        </button>
                    </div>
                </div>
            </div>

            {/* SETTINGS DRAWER (CHECKBOX RULES + BACKGROUND UPLOAD + TITLE) */}
            <div
                className={`fixed inset-y-0 right-0 w-80 sm:w-96 bg-white shadow-2xl z-[80] flex flex-col text-gray-800 font-sans border-l border-gray-200 transition-transform duration-300 ${settingsOpen ? 'translate-x-0' : 'translate-x-full'
                    }`}
            >
                <div className="p-5 bg-emerald-950 text-amber-50 flex justify-between items-center shadow-md">
                    <h2 className="font-bold text-lg flex items-center gap-2">
                        <i className="fa-solid fa-sliders text-amber-300" /> Lucky Draw Settings
                    </h2>
                    <button
                        type="button"
                        aria-label="Close Settings"
                        onClick={() => setSettingsOpen(false)}
                        className="hover:text-amber-300 transition"
                    >
                        <i className="fa-solid fa-xmark text-xl" />
                    </button>
                </div>

                <div className="p-5 flex-1 overflow-y-auto space-y-5">
                    {/* 1. CHECKBOX RULES */}
                    <div className="bg-emerald-50 p-4 rounded-xl border border-emerald-200 space-y-3">
                        <h3 className="text-xs font-black text-emerald-900 uppercase flex items-center gap-2">
                            <i className="fa-solid fa-list-check" /> Draw Rules (Checkbox Controls)
                        </h3>

                        <label className="flex items-start gap-2.5 cursor-pointer bg-white p-2.5 rounded-lg border border-emerald-100">
                            <input
                                type="checkbox"
                                checked={config.rule_remove_winner}
                                onChange={(e) => patchConfig({ rule_remove_winner: e.target.checked })}
                                className="mt-0.5 rounded accent-emerald-700 w-4 h-4 shrink-0"
                            />
                            <div>
                                <div className="text-xs font-bold text-gray-900">Remove Winner After Draw</div>
                                <div className="text-[10px] text-gray-500">Checked: winners leave the wheel (no repeat win). Unchecked: winners stay on wheel.</div>
                            </div>
                        </label>

                        <label className="flex items-start gap-2.5 cursor-pointer bg-white p-2.5 rounded-lg border border-emerald-100">
                            <input
                                type="checkbox"
                                checked={config.rule_filter_master_list}
                                onChange={(e) => patchConfig({ rule_filter_master_list: e.target.checked })}
                                className="mt-0.5 rounded accent-emerald-700 w-4 h-4 shrink-0"
                            />
                            <div>
                                <div className="text-xs font-bold text-gray-900">Filter QR Check-In by Master List</div>
                                <div className="text-[10px] text-gray-500">
                                    Checked (e.g. BIF): verifies QR names against Master List; unmatched wait for Approve. Unchecked (e.g. Dinner): QR enters wheel directly.
                                </div>
                            </div>
                        </label>

                        <label className="flex items-start gap-2.5 cursor-pointer bg-white p-2.5 rounded-lg border border-emerald-100">
                            <input
                                type="checkbox"
                                checked={config.rule_prevent_duplicate_qr}
                                onChange={(e) => patchConfig({ rule_prevent_duplicate_qr: e.target.checked })}
                                className="mt-0.5 rounded accent-emerald-700 w-4 h-4 shrink-0"
                            />
                            <div>
                                <div className="text-xs font-bold text-gray-900">1 Submit Per Phone &amp; Filter Same Names</div>
                                <div className="text-[10px] text-gray-500">
                                    Blocks a guest&apos;s phone from filling a second time; if another device submits the same name, pulls it into Filter for approval.
                                </div>
                            </div>
                        </label>

                        <label className="flex items-start gap-2.5 cursor-pointer bg-white p-2.5 rounded-lg border border-emerald-100">
                            <input
                                type="checkbox"
                                checked={config.rule_auto_round_names}
                                onChange={(e) => patchConfig({ rule_auto_round_names: e.target.checked })}
                                className="mt-0.5 rounded accent-emerald-700 w-4 h-4 shrink-0"
                            />
                            <div>
                                <div className="text-xs font-bold text-gray-900">Auto-Increment Draw Name</div>
                                <div className="text-[10px] text-gray-500">Automatically suggests Draw #1, Draw #2 after each spin.</div>
                            </div>
                        </label>

                        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-emerald-200/70">
                            <div>
                                <label className="block text-[11px] font-bold text-gray-600 mb-1">
                                    Winners / Spin
                                </label>
                                <input
                                    type="number"
                                    min="1"
                                    max="20"
                                    value={config.draw_count}
                                    onChange={(e) =>
                                        patchConfig({ draw_count: Math.max(1, parseInt(e.target.value, 10) || 1) })
                                    }
                                    className="w-full text-xs font-bold border border-emerald-200 rounded-lg px-2.5 py-1.5 bg-white"
                                />
                            </div>
                            <div>
                                <label className="block text-[11px] font-bold text-gray-600 mb-1">
                                    Spin Duration
                                </label>
                                <select
                                    value={config.spin_duration_ms}
                                    onChange={(e) => patchConfig({ spin_duration_ms: Number(e.target.value) })}
                                    className="w-full text-xs font-bold border border-emerald-200 rounded-lg px-2.5 py-1.5 bg-white"
                                >
                                    <option value={3000}>3 sec (Quick)</option>
                                    <option value={5000}>5 sec (Standard)</option>
                                    <option value={8000}>8 sec (Suspense)</option>
                                    <option value={10000}>10 sec (Finale)</option>
                                </select>
                            </div>
                        </div>

                        <div>
                            <div className="flex justify-between text-[11px] font-bold text-gray-600 mb-1">
                                <span>Post-Stop Reveal Delay</span>
                                <span>{((config.reveal_delay_ms ?? 500) / 1000).toFixed(1)}s</span>
                            </div>
                            <input
                                type="range"
                                min="0"
                                max="2000"
                                step="100"
                                value={config.reveal_delay_ms ?? 500}
                                onChange={(e) => patchConfig({ reveal_delay_ms: Number(e.target.value) })}
                                className="w-full"
                            />
                        </div>
                    </div>

                    {/* 2. BACKGROUND UPLOAD & PRESETS */}
                    <div className="bg-amber-50 p-4 rounded-xl border border-amber-200 space-y-3">
                        <h3 className="text-xs font-black text-amber-900 uppercase flex items-center gap-2">
                            <i className="fa-solid fa-image" /> Stage Background
                        </h3>

                        <label className="cursor-pointer flex items-center justify-center gap-2 w-full bg-amber-500 hover:bg-amber-600 text-white text-xs font-black py-2.5 px-3 rounded-xl shadow transition">
                            <i className={`fa-solid ${uploadingBg ? 'fa-circle-notch fa-spin' : 'fa-cloud-arrow-up'}`} />
                            {uploadingBg ? 'Uploading...' : 'Upload & Replace Background'}
                            <input
                                type="file"
                                accept="image/*"
                                disabled={uploadingBg}
                                onChange={handleBgFileUpload}
                                className="hidden"
                            />
                        </label>

                        <div className="grid grid-cols-2 gap-1.5">
                            <button
                                type="button"
                                onClick={() => patchConfig({ bg_image: SKA_POSTER_BG })}
                                className={`col-span-2 text-[11px] font-bold py-1.5 px-2 rounded-lg border transition ${config.bg_image === SKA_POSTER_BG
                                    ? 'bg-emerald-900 text-amber-200 border-emerald-900'
                                    : 'bg-white text-gray-700 border-gray-200'
                                    }`}
                            >
                                SKA Fun Fitness
                            </button>
                            <button
                                type="button"
                                onClick={() => patchConfig({ bg_image: EMERALD_VELVET_BG })}
                                className={`text-[11px] font-bold py-1.5 px-2 rounded-lg border transition ${config.bg_image === EMERALD_VELVET_BG
                                    ? 'bg-emerald-900 text-amber-200 border-emerald-900'
                                    : 'bg-white text-gray-700 border-gray-200'
                                    }`}
                            >
                                Royal Emerald
                            </button>
                            <button
                                type="button"
                                onClick={() => patchConfig({ bg_image: MIDNIGHT_GOLD_BG })}
                                className={`text-[11px] font-bold py-1.5 px-2 rounded-lg border transition ${config.bg_image === MIDNIGHT_GOLD_BG
                                    ? 'bg-emerald-900 text-amber-200 border-emerald-900'
                                    : 'bg-white text-gray-700 border-gray-200'
                                    }`}
                            >
                                Midnight Gold
                            </button>
                            <button
                                type="button"
                                onClick={() => patchConfig({ bg_image: SECRET_GARDEN_BG })}
                                className={`text-[11px] font-bold py-1.5 px-2 rounded-lg border transition ${config.bg_image === SECRET_GARDEN_BG
                                    ? 'bg-emerald-900 text-amber-200 border-emerald-900'
                                    : 'bg-white text-gray-700 border-gray-200'
                                    }`}
                            >
                                Secret Garden
                            </button>
                            <button
                                type="button"
                                onClick={() => patchConfig({ bg_image: CLASSIC_GRADIENT_BG })}
                                className={`text-[11px] font-bold py-1.5 px-2 rounded-lg border transition ${config.bg_image === CLASSIC_GRADIENT_BG
                                    ? 'bg-emerald-900 text-amber-200 border-emerald-900'
                                    : 'bg-white text-gray-700 border-gray-200'
                                    }`}
                            >
                                Classic Gradient
                            </button>
                        </div>

                        <div className="flex gap-2">
                            <input
                                type="url"
                                value={customBgInput}
                                onChange={(e) => setCustomBgInput(e.target.value)}
                                placeholder="Or paste image URL..."
                                className="flex-1 text-xs border border-amber-200 rounded-lg px-2.5 py-1.5 bg-white outline-none"
                            />
                            <button
                                type="button"
                                onClick={() => {
                                    if (customBgInput.trim()) {
                                        patchConfig({ bg_image: `url(${customBgInput.trim()})` });
                                    }
                                }}
                                className="bg-amber-700 text-white text-xs font-bold px-3 rounded-lg hover:bg-amber-800"
                            >
                                Apply
                            </button>
                        </div>

                        <div>
                            <div className="flex justify-between text-[11px] font-bold text-gray-600 mb-1">
                                <span>Backdrop Tint Overlay</span>
                                <span>{config.mask_opacity ?? 0}%</span>
                            </div>
                            <input
                                type="range"
                                min="0"
                                max="80"
                                value={config.mask_opacity ?? 0}
                                onChange={(e) => patchConfigDebounced({ mask_opacity: Number(e.target.value) })}
                                className="w-full"
                            />
                        </div>
                    </div>

                    {/* 3. TOP TITLE SETTINGS */}
                    <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
                        <h3 className="text-xs font-black text-slate-700 uppercase flex items-center gap-2">
                            <i className="fa-solid fa-text-height" /> Title Settings
                        </h3>
                        <input
                            type="text"
                            value={config.title}
                            onFocus={() => {
                                isEditingTitleRef.current = true;
                            }}
                            onChange={(e) => patchConfigDebounced({ title: e.target.value })}
                            onBlur={(e) => {
                                isEditingTitleRef.current = false;
                                if (debouncedSaveTimerRef.current) {
                                    clearTimeout(debouncedSaveTimerRef.current);
                                    debouncedSaveTimerRef.current = null;
                                }
                                debouncedPatchRef.current = {};
                                patchConfig({ title: e.target.value });
                            }}
                            placeholder="Event Lucky Draw Title"
                            className="w-full text-xs font-bold border border-slate-200 rounded-lg px-3 py-2 bg-white outline-none focus:ring-2 focus:ring-emerald-600 select-text"
                        />
                        <div className="grid grid-cols-2 gap-2">
                            <div>
                                <div className="flex justify-between text-[11px] font-bold text-gray-500 mb-1">
                                    <span>Size</span>
                                    <span>{config.title_size}px</span>
                                </div>
                                <input
                                    type="range"
                                    min="18"
                                    max="72"
                                    value={config.title_size}
                                    onChange={(e) => patchConfigDebounced({ title_size: Number(e.target.value) })}
                                    className="w-full"
                                />
                            </div>
                            <div>
                                <div className="flex justify-between text-[11px] font-bold text-gray-500 mb-1">
                                    <span>Top Offset</span>
                                    <span>{config.title_pos}px</span>
                                </div>
                                <input
                                    type="range"
                                    min="6"
                                    max="140"
                                    value={config.title_pos}
                                    onChange={(e) => patchConfigDebounced({ title_pos: Number(e.target.value) })}
                                    className="w-full"
                                />
                            </div>
                        </div>
                        <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold text-gray-600">Title Color</span>
                            <div className="flex items-center gap-2">
                                {['#fef3c7', '#ffffff', '#2c4435', '#fbbf24'].map((c) => (
                                    <button
                                        key={c}
                                        type="button"
                                        onClick={() => patchConfig({ title_color: c })}
                                        className="w-5 h-5 rounded-full border border-gray-300 shadow-xs"
                                        style={{ backgroundColor: c }}
                                    />
                                ))}
                                <input
                                    type="color"
                                    value={config.title_color}
                                    onChange={(e) => patchConfig({ title_color: e.target.value })}
                                    className="w-6 h-6 rounded cursor-pointer border-0"
                                />
                            </div>
                        </div>
                    </div>

                    {/* 4. POOL RESET ACTIONS (ISOLATED TO THIS SCOPE ONLY!) */}
                    <div className="space-y-2.5 border-t border-gray-100 pt-4">
                        <h3 className="text-xs font-black text-gray-500 uppercase">
                            Pool Reset ({scope === 'home' ? 'Homepage Standalone' : projectName || 'This Event'})
                        </h3>
                        <button
                            type="button"
                            onClick={handleResetAllRounds}
                            className="w-full bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-bold py-2.5 rounded-xl transition text-xs flex items-center justify-center gap-2"
                        >
                            <i className="fa-solid fa-rotate-left" /> Reset All Winners & Rounds
                        </button>
                        <button
                            type="button"
                            onClick={async () => {
                                const res = await Swal.fire({
                                    title: 'Clear All Wheel Participants?',
                                    text: 'Deletes all checked-in entries in this Lucky Draw only. Your Master List and other events are untouched.',
                                    icon: 'warning',
                                    showCancelButton: true,
                                    confirmButtonColor: '#dc2626',
                                    confirmButtonText: 'Clear Wheel Pool',
                                });
                                if (!res.isConfirmed) return;
                                await clearLuckyDrawEntries(scope);
                                await refreshData(true);
                                broadcastRefresh();
                                Swal.fire('Cleared', 'Wheel entries cleared cleanly.', 'success');
                            }}
                            className="w-full text-red-600 hover:bg-red-50 font-bold py-2 rounded-xl transition text-xs flex items-center justify-center gap-2"
                        >
                            <i className="fa-solid fa-trash" /> Clear Wheel Entries Only
                        </button>
                    </div>
                </div>
            </div>

            {/* BULK IMPORT MASTER LIST MODAL */}
            {importModalOpen && (
                <div className="fixed inset-0 z-[110] bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-amber-200 space-y-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <h3 className="font-black text-emerald-950 text-base">Import Pre-Registered Master List</h3>
                                <p className="text-xs text-gray-500">
                                    Paste names (one per line or copied from Excel). Duplicates and line numbers are cleaned automatically.
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setImportModalOpen(false)}
                                className="text-gray-400 hover:text-gray-700 text-lg"
                            >
                                <i className="fa-solid fa-xmark" />
                            </button>
                        </div>

                        <textarea
                            rows={10}
                            value={importText}
                            onChange={(e) => setImportText(e.target.value)}
                            placeholder={'1\tAfi Agham\n2\tAizuddin Asyraf Mohd Gusti\nAmir Izzat Raduan\n...'}
                            className="w-full text-xs font-mono border border-gray-300 rounded-xl p-3 text-gray-900 outline-none focus:ring-2 focus:ring-emerald-600"
                        />

                        <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-emerald-800">
                                Parsed {parsedImportCount} unique name(s)
                            </span>
                            <div className="flex gap-2">
                                <button
                                    type="button"
                                    onClick={() => setImportModalOpen(false)}
                                    className="px-4 py-2 text-xs font-bold text-gray-600 hover:bg-gray-100 rounded-lg"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="button"
                                    disabled={importingMaster || parsedImportCount === 0}
                                    onClick={handleImportMasterSubmit}
                                    className="px-5 py-2 text-xs font-black bg-emerald-800 hover:bg-emerald-700 disabled:opacity-50 text-amber-100 rounded-lg transition"
                                >
                                    {importingMaster ? 'Saving...' : 'Save to Master List'}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* QR CODE CHECK-IN POSTER MODAL */}
            {qrModalOpen && (() => {
                const modalBgUrl = extractBgUrl(config.bg_image);
                return (
                <div className="fixed inset-0 z-[110] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="bg-white rounded-3xl max-w-md w-full overflow-hidden shadow-2xl border-2 border-amber-300 text-center relative">
                        {modalBgUrl && (
                            <div className="relative w-full h-36 overflow-hidden">
                                <img
                                    src={modalBgUrl}
                                    alt={config.title || 'Event Backdrop'}
                                    className="w-full h-full object-cover object-center"
                                />
                                <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-white/95" />
                            </div>
                        )}
                        <button
                            type="button"
                            onClick={() => setQrModalOpen(false)}
                            className="absolute top-3 right-3 w-8 h-8 rounded-full bg-white/85 hover:bg-white text-gray-700 shadow flex items-center justify-center text-base z-10"
                        >
                            <i className="fa-solid fa-xmark" />
                        </button>

                        <div className={`px-6 pb-6 space-y-4 ${modalBgUrl ? '-mt-4 relative z-10' : 'pt-6'}`}>
                            <div>
                                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-100 text-teal-900 text-[11px] font-black uppercase tracking-wider mb-2">
                                    <i className="fa-solid fa-qrcode" />
                                    Guest QR Check-In
                                </div>
                                <h3 className="font-black text-lg text-gray-900">{config.title || projectName}</h3>
                                <p className="text-xs text-gray-500 mt-0.5">
                                    {projectVenue ? `📍 ${projectVenue}` : 'Scan QR code to enter Lucky Draw'}
                                </p>
                            </div>

                            <div className="inline-flex p-4 bg-white rounded-2xl border-2 border-teal-900/15 shadow-inner">
                                <QRCodeCanvas
                                    id="ld-qr-canvas"
                                    value={qrCheckInUrl}
                                    size={220}
                                    level="M"
                                    includeMargin
                                />
                            </div>

                            <div className="bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-[11px] font-mono text-gray-700 break-all">
                                {qrCheckInUrl}
                            </div>

                            <div className="grid grid-cols-3 gap-2">
                                <button
                                    type="button"
                                    onClick={handleCopyQrUrl}
                                    className="bg-gray-900 hover:bg-gray-800 text-white text-xs font-bold py-2.5 rounded-xl transition"
                                >
                                    <i className={`fa-solid ${copiedQrLink ? 'fa-check' : 'fa-copy'} mr-1`} />
                                    {copiedQrLink ? 'Copied' : 'Copy'}
                                </button>
                                <Link
                                    href={`/public/lucky-draw/${scope}`}
                                    target="_blank"
                                    className="bg-emerald-800 hover:bg-emerald-700 text-amber-100 text-xs font-bold py-2.5 rounded-xl transition flex items-center justify-center gap-1"
                                >
                                    <i className="fa-solid fa-arrow-up-right-from-square" /> Open
                                </Link>
                                <button
                                    type="button"
                                    onClick={handleDownloadQrPng}
                                    className="bg-amber-500 hover:bg-amber-400 text-emerald-950 text-xs font-black py-2.5 rounded-xl transition"
                                >
                                    <i className="fa-solid fa-download mr-1" /> Poster
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
                );
            })()}

            <audio ref={winSoundRef} src="/assets/celebrate.mp3" preload="metadata" />
        </div>
    );
}
