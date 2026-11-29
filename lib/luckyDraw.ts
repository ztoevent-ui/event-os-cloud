import { supabase } from '@/lib/supabaseClient';

export type LuckyDrawScope = 'home' | string;
export type LuckyDrawEntryStatus = 'approved' | 'pending' | 'rejected';

export type LuckyDrawConfig = {
    title: string;
    title_size: number;
    title_pos: number;
    title_color: string;
    bg_image: string;
    mask_color: 'white' | 'black';
    mask_opacity: number;
    rule_remove_winner: boolean;
    rule_filter_master_list: boolean;
    rule_prevent_duplicate_qr: boolean;
    rule_auto_round_names: boolean;
    draw_count: number;
    spin_duration_ms: number;
    reveal_delay_ms: number;
    master_list: string[];
    updated_at?: string;
};

export type LuckyDrawEntry = {
    id: string;
    name: string;
    normalized_name: string;
    status: LuckyDrawEntryStatus;
    source: 'qr' | 'manual' | 'master_import';
    matched_master_name?: string | null;
    flag_reason?: 'unlisted' | 'duplicate_name' | null;
    duplicate_of?: string | null;
    device_id?: string | null;
    won_prize: boolean;
    won_at?: string | null;
    won_round_id?: string | null;
    won_round_name?: string | null;
    created_at: string;
};

export type LuckyDrawRoundWinner = {
    entry_id: string;
    name: string;
};

export type LuckyDrawRound = {
    id: string;
    round_number: number;
    round_name: string;
    draw_count: number;
    remove_after_win: boolean;
    winners: LuckyDrawRoundWinner[];
    created_at: string;
};

export const SECRET_GARDEN_BG = 'url(/assets/smds-secret-garden-bg.jpg)';
export const EMERALD_VELVET_BG = 'radial-gradient(circle at 50% 35%, #0f766e 0%, #064e3b 52%, #022c22 100%)';
export const MIDNIGHT_GOLD_BG = 'radial-gradient(circle at 50% 35%, #312e81 0%, #0f172a 58%, #020617 100%)';
export const CLASSIC_GRADIENT_BG = 'url(https://img.freepik.com/free-vector/gradient-lucky-draw-background_23-2150063963.jpg)';

export function defaultLuckyDrawConfig(scope: LuckyDrawScope, projectName?: string): LuckyDrawConfig {
    const isHome = scope === 'home';
    return {
        title: isHome ? 'ZTO Lucky Draw' : `${projectName || 'Event'} Lucky Draw`,
        title_size: 28,
        title_pos: 16,
        title_color: '#fef3c7',
        bg_image: isHome ? SECRET_GARDEN_BG : EMERALD_VELVET_BG,
        mask_color: 'white',
        mask_opacity: 0,
        rule_remove_winner: true,
        rule_filter_master_list: false,
        rule_prevent_duplicate_qr: true,
        rule_auto_round_names: true,
        draw_count: 1,
        spin_duration_ms: 8000,
        reveal_delay_ms: 500,
        master_list: [],
    };
}

export function getScopeMeta(scope: LuckyDrawScope) {
    if (scope === 'home') {
        return {
            projectId: null as string | null,
            configTool: 'lucky_draw_home_config',
            entryTool: 'lucky_draw_home_entry',
            roundTool: 'lucky_draw_home_round',
        };
    }
    return {
        projectId: scope,
        configTool: 'lucky_draw_config',
        entryTool: 'lucky_draw_entry',
        roundTool: 'lucky_draw_round',
    };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function scopeProjectFilter<T extends { is: (col: string, val: null) => T; eq: (col: string, val: string) => T }>(
    query: T,
    projectId: string | null
): T {
    return projectId === null ? query.is('project_id', null) : query.eq('project_id', projectId);
}

export function normalizeGuestName(raw: string): string {
    return raw
        .trim()
        .toLowerCase()
        .replace(/[.,'`’"]/g, '')
        .replace(/\s+/g, ' ');
}

export function parseMasterRosterText(raw: string): string[] {
    const lines = raw.split(/\r?\n/);
    const seen = new Set<string>();
    const result: string[] = [];

    for (const line of lines) {
        // Strip leading numbering like "1\tAfi", "1. Afi", "1) Afi", "- Afi", "• Afi"
        const cleaned = line
            .replace(/^\s*(?:\d+[\t.)\-:\s]+|[-•*]\s+)/, '')
            .replace(/\s+/g, ' ')
            .trim();
        if (!cleaned) continue;
        const norm = normalizeGuestName(cleaned);
        if (!norm || seen.has(norm)) continue;
        seen.add(norm);
        result.push(cleaned);
    }
    return result;
}

export function findMasterMatch(fullName: string, masterList: string[]): string | null {
    const target = normalizeGuestName(fullName);
    if (!target) return null;
    for (const candidate of masterList) {
        if (normalizeGuestName(candidate) === target) {
            return candidate;
        }
    }
    return null;
}

export async function fetchLuckyDrawConfig(scope: LuckyDrawScope, projectName?: string): Promise<LuckyDrawConfig> {
    const meta = getScopeMeta(scope);
    const baseQuery = supabase
        .from('tool_states')
        .select('id, current_state')
        .eq('tool_name', meta.configTool);

    const { data, error } = await scopeProjectFilter(baseQuery, meta.projectId)
        .order('updated_at', { ascending: false })
        .limit(1)
        .maybeSingle();

    const defaults = defaultLuckyDrawConfig(scope, projectName);
    if (error || !data?.current_state) return defaults;

    return {
        ...defaults,
        ...(data.current_state as Partial<LuckyDrawConfig>),
        master_list: Array.isArray((data.current_state as LuckyDrawConfig).master_list)
            ? (data.current_state as LuckyDrawConfig).master_list
            : [],
    };
}

const configWriteQueue = new Map<string, Promise<LuckyDrawConfig>>();

export function upsertLuckyDrawConfig(
    scope: LuckyDrawScope,
    patch: Partial<LuckyDrawConfig>,
    projectName?: string
): Promise<LuckyDrawConfig> {
    const key = scope || 'home';
    const prev = configWriteQueue.get(key) || Promise.resolve(defaultLuckyDrawConfig(scope, projectName));

    const next = prev
        .catch(() => defaultLuckyDrawConfig(scope, projectName))
        .then(async () => {
            const meta = getScopeMeta(scope);
            const baseQuery = supabase
                .from('tool_states')
                .select('id, current_state')
                .eq('tool_name', meta.configTool);

            const { data: rows } = await scopeProjectFilter(baseQuery, meta.projectId)
                .order('updated_at', { ascending: false });

            const existing = rows?.[0];
            const defaults = defaultLuckyDrawConfig(scope, projectName);
            const current = existing?.current_state
                ? { ...defaults, ...(existing.current_state as Partial<LuckyDrawConfig>) }
                : defaults;

            const nextConfig: LuckyDrawConfig = {
                ...current,
                ...patch,
                updated_at: new Date().toISOString(),
            };

            if (existing?.id) {
                const { error } = await supabase
                    .from('tool_states')
                    .update({ current_state: nextConfig, updated_at: new Date().toISOString() })
                    .eq('id', existing.id);
                if (error) throw new Error(error.message);

                // Clean up any accidental extra config rows for this scope if present
                if (rows && rows.length > 1) {
                    const staleIds = rows.slice(1).map((r) => r.id);
                    await supabase.from('tool_states').delete().in('id', staleIds);
                }
            } else {
                const { error } = await supabase.from('tool_states').insert({
                    project_id: meta.projectId,
                    tool_name: meta.configTool,
                    current_state: nextConfig,
                });
                if (error) throw new Error(error.message);
            }

            return nextConfig;
        });

    configWriteQueue.set(key, next);
    return next;
}

export async function fetchLuckyDrawEntries(scope: LuckyDrawScope): Promise<LuckyDrawEntry[]> {
    const meta = getScopeMeta(scope);
    const baseQuery = supabase
        .from('tool_states')
        .select('id, current_state, updated_at')
        .eq('tool_name', meta.entryTool);

    const { data, error } = await scopeProjectFilter(baseQuery, meta.projectId).order('updated_at', { ascending: true });
    if (error || !data) return [];

    return data
        .filter((r) => r.current_state && r.current_state.name)
        .map((r) => {
            const st = r.current_state as Omit<LuckyDrawEntry, 'id'>;
            return {
                id: r.id,
                name: st.name,
                normalized_name: st.normalized_name || normalizeGuestName(st.name),
                status: st.status || 'approved',
                source: st.source || 'manual',
                matched_master_name: st.matched_master_name ?? null,
                flag_reason: st.flag_reason ?? null,
                duplicate_of: st.duplicate_of ?? null,
                device_id: st.device_id ?? null,
                won_prize: Boolean(st.won_prize),
                won_at: st.won_at ?? null,
                won_round_id: st.won_round_id ?? null,
                won_round_name: st.won_round_name ?? null,
                created_at: st.created_at || r.updated_at || new Date().toISOString(),
            };
        });
}

export async function fetchLuckyDrawRounds(scope: LuckyDrawScope): Promise<LuckyDrawRound[]> {
    const meta = getScopeMeta(scope);
    const baseQuery = supabase
        .from('tool_states')
        .select('id, current_state, updated_at')
        .eq('tool_name', meta.roundTool);

    const { data, error } = await scopeProjectFilter(baseQuery, meta.projectId).order('updated_at', { ascending: false });
    if (error || !data) return [];

    return data
        .filter((r) => r.current_state && r.current_state.round_name)
        .map((r) => {
            const st = r.current_state as Omit<LuckyDrawRound, 'id'>;
            return {
                id: r.id,
                round_number: st.round_number || 1,
                round_name: st.round_name,
                draw_count: st.draw_count || 1,
                remove_after_win: st.remove_after_win !== false,
                winners: Array.isArray(st.winners) ? st.winners : [],
                created_at: st.created_at || r.updated_at || new Date().toISOString(),
            };
        });
}

export async function fetchLuckyDrawBundle(scope: LuckyDrawScope, projectName?: string) {
    const [config, entries, rounds] = await Promise.all([
        fetchLuckyDrawConfig(scope, projectName),
        fetchLuckyDrawEntries(scope),
        fetchLuckyDrawRounds(scope),
    ]);
    return { config, entries, rounds };
}

export async function addLuckyDrawEntry(
    scope: LuckyDrawScope,
    name: string,
    options: {
        status?: LuckyDrawEntryStatus;
        source?: 'qr' | 'manual' | 'master_import';
        matched_master_name?: string | null;
        flag_reason?: 'unlisted' | 'duplicate_name' | null;
        duplicate_of?: string | null;
        device_id?: string | null;
    } = {}
): Promise<LuckyDrawEntry> {
    const cleanName = name.replace(/\s+/g, ' ').trim();
    if (!cleanName) throw new Error('Guest name is required.');
    const meta = getScopeMeta(scope);
    const nowIso = new Date().toISOString();

    const state = {
        name: cleanName,
        normalized_name: normalizeGuestName(cleanName),
        status: options.status || 'approved',
        source: options.source || 'manual',
        matched_master_name: options.matched_master_name ?? null,
        flag_reason: options.flag_reason ?? null,
        duplicate_of: options.duplicate_of ?? null,
        device_id: options.device_id ?? null,
        won_prize: false,
        won_at: null,
        won_round_id: null,
        won_round_name: null,
        created_at: nowIso,
    };

    const { data, error } = await supabase
        .from('tool_states')
        .insert({
            project_id: meta.projectId,
            tool_name: meta.entryTool,
            current_state: state,
        })
        .select('id, current_state')
        .single();

    if (error) throw new Error(error.message);
    return { ...(data.current_state as Omit<LuckyDrawEntry, 'id'>), id: data.id };
}

export async function importMasterNamesToWheel(scope: LuckyDrawScope, masterNames: string[]): Promise<number> {
    const existing = await fetchLuckyDrawEntries(scope);
    const existingNorms = new Set(
        existing.filter((e) => e.status !== 'rejected').map((e) => e.normalized_name)
    );
    const meta = getScopeMeta(scope);
    const nowIso = new Date().toISOString();

    const toInsert = masterNames
        .map((n) => n.replace(/\s+/g, ' ').trim())
        .filter((n) => {
            const norm = normalizeGuestName(n);
            if (!norm || existingNorms.has(norm)) return false;
            existingNorms.add(norm);
            return true;
        })
        .map((name) => ({
            project_id: meta.projectId,
            tool_name: meta.entryTool,
            current_state: {
                name,
                normalized_name: normalizeGuestName(name),
                status: 'approved' as LuckyDrawEntryStatus,
                source: 'master_import' as const,
                matched_master_name: name,
                won_prize: false,
                won_at: null,
                won_round_id: null,
                won_round_name: null,
                created_at: nowIso,
            },
        }));

    if (toInsert.length === 0) return 0;

    // Insert in chunks of 100 to avoid oversized payloads
    for (let i = 0; i < toInsert.length; i += 100) {
        const chunk = toInsert.slice(i, i + 100);
        const { error } = await supabase.from('tool_states').insert(chunk);
        if (error) throw new Error(error.message);
    }
    return toInsert.length;
}

export async function updateLuckyDrawEntry(
    entry: LuckyDrawEntry,
    patch: Partial<Omit<LuckyDrawEntry, 'id'>>
): Promise<LuckyDrawEntry> {
    const { id, ...rest } = entry;
    const nextState = { ...rest, ...patch };
    const { error } = await supabase
        .from('tool_states')
        .update({ current_state: nextState, updated_at: new Date().toISOString() })
        .eq('id', id);
    if (error) throw new Error(error.message);
    return { ...nextState, id };
}

export async function deleteLuckyDrawEntry(entryId: string): Promise<void> {
    const { error } = await supabase.from('tool_states').delete().eq('id', entryId);
    if (error) throw new Error(error.message);
}

export async function clearLuckyDrawEntries(scope: LuckyDrawScope): Promise<void> {
    const meta = getScopeMeta(scope);
    const baseQuery = supabase.from('tool_states').delete().eq('tool_name', meta.entryTool);
    const { error } = await scopeProjectFilter(baseQuery, meta.projectId);
    if (error) throw new Error(error.message);
}

export async function submitPublicQrCheckIn(
    scope: LuckyDrawScope,
    rawFullName: string,
    deviceId?: string | null
): Promise<{
    outcome: 'approved' | 'pending' | 'duplicate_pending' | 'device_locked';
    entry?: LuckyDrawEntry;
    existingStatus?: LuckyDrawEntryStatus;
    matchedMasterName?: string | null;
}> {
    const cleanName = rawFullName.replace(/\s+/g, ' ').trim();
    const norm = normalizeGuestName(cleanName);
    if (!norm) throw new Error('Please enter your full name.');

    const [config, entries] = await Promise.all([
        fetchLuckyDrawConfig(scope),
        fetchLuckyDrawEntries(scope),
    ]);

    const activeEntries = entries.filter((e) => e.status === 'approved' || e.status === 'pending');

    if (config.rule_prevent_duplicate_qr) {
        // 1. Block same device from submitting a second time
        if (deviceId) {
            const onSameDevice = activeEntries.find((e) => e.device_id === deviceId);
            if (onSameDevice) {
                return {
                    outcome: 'device_locked',
                    entry: onSameDevice,
                    existingStatus: onSameDevice.status,
                    matchedMasterName: onSameDevice.matched_master_name,
                };
            }
        }

        // 2. If another phone submits a matching/duplicate name, pull it to Filter for organizer review!
        const duplicateHit = activeEntries.find((e) => e.normalized_name === norm);
        if (duplicateHit) {
            const entry = await addLuckyDrawEntry(scope, cleanName, {
                status: 'pending',
                source: 'qr',
                matched_master_name: null,
                flag_reason: 'duplicate_name',
                duplicate_of: duplicateHit.name,
                device_id: deviceId || null,
            });
            return {
                outcome: 'duplicate_pending',
                entry,
                existingStatus: 'pending',
                matchedMasterName: duplicateHit.name,
            };
        }
    }

    if (config.rule_filter_master_list) {
        const match = findMasterMatch(cleanName, config.master_list || []);
        if (match) {
            const entry = await addLuckyDrawEntry(scope, match, {
                status: 'approved',
                source: 'qr',
                matched_master_name: match,
                flag_reason: null,
                device_id: deviceId || null,
            });
            return { outcome: 'approved', entry, matchedMasterName: match };
        }
        const entry = await addLuckyDrawEntry(scope, cleanName, {
            status: 'pending',
            source: 'qr',
            matched_master_name: null,
            flag_reason: 'unlisted',
            device_id: deviceId || null,
        });
        return { outcome: 'pending', entry, matchedMasterName: null };
    }

    // Open Check-In (filter disabled, e.g., regular dinner): enters wheel directly!
    const entry = await addLuckyDrawEntry(scope, cleanName, {
        status: 'approved',
        source: 'qr',
        matched_master_name: null,
        flag_reason: null,
        device_id: deviceId || null,
    });
    return { outcome: 'approved', entry, matchedMasterName: null };
}

export async function recordSpinRoundAndMarkWinners(
    scope: LuckyDrawScope,
    params: {
        roundNumber: number;
        roundName: string;
        drawCount: number;
        removeAfterWin: boolean;
        pickedEntries: LuckyDrawEntry[];
    }
): Promise<LuckyDrawRound> {
    const meta = getScopeMeta(scope);
    const nowIso = new Date().toISOString();

    const roundState = {
        round_number: params.roundNumber,
        round_name: params.roundName.trim() || `Draw #${params.roundNumber}`,
        draw_count: params.drawCount,
        remove_after_win: params.removeAfterWin,
        winners: params.pickedEntries.map((e) => ({ entry_id: e.id, name: e.name })),
        created_at: nowIso,
    };

    const { data: insertedRound, error: roundErr } = await supabase
        .from('tool_states')
        .insert({
            project_id: meta.projectId,
            tool_name: meta.roundTool,
            current_state: roundState,
        })
        .select('id, current_state')
        .single();

    if (roundErr) throw new Error(roundErr.message);

    if (params.removeAfterWin) {
        await Promise.all(
            params.pickedEntries.map((entry) =>
                updateLuckyDrawEntry(entry, {
                    won_prize: true,
                    won_at: nowIso,
                    won_round_id: insertedRound.id,
                    won_round_name: roundState.round_name,
                })
            )
        );
    }

    return {
        ...(insertedRound.current_state as Omit<LuckyDrawRound, 'id'>),
        id: insertedRound.id,
    };
}

export async function undoWinnerInRound(
    scope: LuckyDrawScope,
    round: LuckyDrawRound,
    entryId: string,
    allEntries: LuckyDrawEntry[],
    remainingRounds: LuckyDrawRound[]
): Promise<void> {
    const nextWinners = round.winners.filter((w) => w.entry_id !== entryId);
    if (nextWinners.length === 0) {
        await supabase.from('tool_states').delete().eq('id', round.id);
    } else {
        const { id, ...rest } = round;
        await supabase
            .from('tool_states')
            .update({ current_state: { ...rest, winners: nextWinners }, updated_at: new Date().toISOString() })
            .eq('id', id);
    }

    // Only mark won_prize = false if this entry doesn't appear in another remaining removeAfterWin round
    const stillWonElsewhere = remainingRounds.some(
        (r) => r.id !== round.id && r.remove_after_win && r.winners.some((w) => w.entry_id === entryId)
    );
    if (!stillWonElsewhere) {
        const entry = allEntries.find((e) => e.id === entryId);
        if (entry && entry.won_prize) {
            await updateLuckyDrawEntry(entry, {
                won_prize: false,
                won_at: null,
                won_round_id: null,
                won_round_name: null,
            });
        }
    }
    void scope;
}

export async function undoWholeRound(
    round: LuckyDrawRound,
    allEntries: LuckyDrawEntry[],
    allRounds: LuckyDrawRound[]
): Promise<void> {
    await supabase.from('tool_states').delete().eq('id', round.id);
    const otherRounds = allRounds.filter((r) => r.id !== round.id);

    await Promise.all(
        round.winners.map(async (w) => {
            const stillWonElsewhere = otherRounds.some(
                (r) => r.remove_after_win && r.winners.some((x) => x.entry_id === w.entry_id)
            );
            if (!stillWonElsewhere) {
                const entry = allEntries.find((e) => e.id === w.entry_id);
                if (entry && entry.won_prize) {
                    await updateLuckyDrawEntry(entry, {
                        won_prize: false,
                        won_at: null,
                        won_round_id: null,
                        won_round_name: null,
                    });
                }
            }
        })
    );
}

export async function resetAllRoundsAndWinners(scope: LuckyDrawScope): Promise<void> {
    const meta = getScopeMeta(scope);
    const entries = await fetchLuckyDrawEntries(scope);

    // Delete all rounds for this scope
    const delRoundsQuery = supabase.from('tool_states').delete().eq('tool_name', meta.roundTool);
    const { error: delErr } = await scopeProjectFilter(delRoundsQuery, meta.projectId);
    if (delErr) throw new Error(delErr.message);

    // Reset won_prize = false on every entry for this scope
    await Promise.all(
        entries
            .filter((e) => e.won_prize)
            .map((e) =>
                updateLuckyDrawEntry(e, {
                    won_prize: false,
                    won_at: null,
                    won_round_id: null,
                    won_round_name: null,
                })
            )
    );
}

export async function uploadLuckyDrawBackground(file: File, scope: LuckyDrawScope): Promise<string> {
    let uploadBlob: Blob = file;
    let contentType = file.type || 'image/jpeg';
    let ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
    let fallbackDataUrl = '';

    if (typeof window !== 'undefined' && file.type.startsWith('image/')) {
        const rawUrl = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result));
            reader.onerror = reject;
            reader.readAsDataURL(file);
        });
        fallbackDataUrl = rawUrl;

        try {
            const img = await new Promise<HTMLImageElement>((resolve, reject) => {
                const image = new Image();
                image.onload = () => resolve(image);
                image.onerror = reject;
                image.src = rawUrl;
            });
            const maxW = 1920;
            const scale = img.width > maxW ? maxW / img.width : 1;
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(img.width * scale));
            canvas.height = Math.max(1, Math.round(img.height * scale));
            const ctx = canvas.getContext('2d');
            if (ctx) {
                ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                fallbackDataUrl = canvas.toDataURL('image/jpeg', 0.85);
                const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', 0.85));
                if (blob) {
                    uploadBlob = blob;
                    contentType = 'image/jpeg';
                    ext = 'jpg';
                }
            }
        } catch {
            // Keep original dataUrl / file
        }
    }

    try {
        const safeScope = scope.replace(/[^a-zA-Z0-9_-]/g, '');
        const storagePath = `lucky-draw-bg/${safeScope}/${Date.now()}_${Math.random().toString(36).slice(2, 7)}.${ext}`;
        const { error } = await supabase.storage
            .from('logo')
            .upload(storagePath, uploadBlob, { contentType, upsert: false });

        if (!error) {
            const { data: pub } = supabase.storage.from('logo').getPublicUrl(storagePath);
            if (pub?.publicUrl) {
                return `url(${pub.publicUrl})`;
            }
        }
    } catch {
        // Fallback smoothly to compressed DataURL stored in config if bucket policy blocks upload
    }

    if (fallbackDataUrl) return `url(${fallbackDataUrl})`;
    throw new Error('Could not process background image.');
}
