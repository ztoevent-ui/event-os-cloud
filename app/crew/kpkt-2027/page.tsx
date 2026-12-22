'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BedDouble,
  Bus,
  Check,
  KeyRound,
  LogOut,
  RefreshCw,
  Search,
  ShieldAlert,
  UserCheck,
} from 'lucide-react';
import { supabase } from '@/lib/supabaseClient';
import {
  type KpktDelegate,
  type KpktRoom,
  type KpktVehicle,
  type VehicleStatus,
  VEHICLE_STATUS_META,
} from '@/lib/kpkt2027';

const PIN_STORAGE_KEY = 'kpkt_2027_crew_pin';
const STATUS_ORDER: VehicleStatus[] = ['standby', 'boarding', 'departed', 'arrived'];

export default function KpktCrewPage() {
  const [pinInput, setPinInput] = useState('');
  const [verifiedPin, setVerifiedPin] = useState<string | null>(null);
  const [authError, setAuthError] = useState('');
  const [verifying, setVerifying] = useState(false);

  const [tab, setTab] = useState<'boarding' | 'checkin'>('boarding');
  const [vehicles, setVehicles] = useState<KpktVehicle[]>([]);
  const [rooms, setRooms] = useState<KpktRoom[]>([]);
  const [delegates, setDelegates] = useState<KpktDelegate[]>([]);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>('');
  const [search, setSearch] = useState('');
  const [loadingOps, setLoadingOps] = useState(false);
  const [toast, setToast] = useState('');

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 2200);
  };

  const fetchOps = useCallback(async (pin: string) => {
    setLoadingOps(true);
    try {
      const { data, error } = await supabase.rpc('kpkt_crew_get_ops', {
        input_pin: pin,
      });
      if (error || !data) {
        setAuthError('Session expired or invalid PIN.');
        setVerifiedPin(null);
        sessionStorage.removeItem(PIN_STORAGE_KEY);
        return;
      }
      const nextVehicles = (data.vehicles ?? []) as KpktVehicle[];
      const nextRooms = (data.rooms ?? []) as KpktRoom[];
      const nextDelegates = (data.delegates ?? []) as KpktDelegate[];
      setVehicles(nextVehicles);
      setRooms(nextRooms);
      setDelegates(nextDelegates);
      setSelectedVehicleId((prev) =>
        prev && nextVehicles.some((v) => v.id === prev)
          ? prev
          : nextVehicles[0]?.id ?? ''
      );
    } finally {
      setLoadingOps(false);
    }
  }, []);

  useEffect(() => {
    const saved = typeof window !== 'undefined' ? sessionStorage.getItem(PIN_STORAGE_KEY) : null;
    if (saved) {
      setVerifiedPin(saved);
      fetchOps(saved);
    }
  }, [fetchOps]);

  const handlePinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = pinInput.trim();
    if (!cleaned) return;
    setVerifying(true);
    setAuthError('');
    try {
      const { data, error } = await supabase.rpc('kpkt_verify_crew_pin', {
        input_pin: cleaned,
      });
      if (error || data !== true) {
        setAuthError('Incorrect PIN. Please check with Tony / Connie.');
        return;
      }
      sessionStorage.setItem(PIN_STORAGE_KEY, cleaned);
      setVerifiedPin(cleaned);
      setPinInput('');
      await fetchOps(cleaned);
    } catch {
      setAuthError('Could not verify PIN. Check connection.');
    } finally {
      setVerifying(false);
    }
  };

  const handleLogout = () => {
    sessionStorage.removeItem(PIN_STORAGE_KEY);
    setVerifiedPin(null);
    setVehicles([]);
    setRooms([]);
    setDelegates([]);
  };

  const roomMap = useMemo(() => {
    const m = new Map<string, KpktRoom>();
    rooms.forEach((r) => m.set(r.id, r));
    return m;
  }, [rooms]);

  const selectedVehicle = useMemo(
    () => vehicles.find((v) => v.id === selectedVehicleId) ?? null,
    [vehicles, selectedVehicleId]
  );

  const vehiclePassengers = useMemo(
    () => delegates.filter((d) => d.vehicle_id === selectedVehicleId),
    [delegates, selectedVehicleId]
  );

  const boardedCount = useMemo(
    () => vehiclePassengers.filter((p) => p.boarded_status).length,
    [vehiclePassengers]
  );

  const filteredCheckinDelegates = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return delegates;
    return delegates.filter(
      (d) =>
        d.full_name.toLowerCase().includes(q) ||
        (d.phone_last4 ?? '').includes(q) ||
        (d.organization ?? '').toLowerCase().includes(q)
    );
  }, [delegates, search]);

  const toggleBoarded = async (delegate: KpktDelegate) => {
    if (!verifiedPin) return;
    const next = !delegate.boarded_status;
    setDelegates((prev) =>
      prev.map((d) => (d.id === delegate.id ? { ...d, boarded_status: next } : d))
    );
    const { error } = await supabase.rpc('kpkt_crew_toggle_boarded', {
      input_pin: verifiedPin,
      delegate_id: delegate.id,
      new_status: next,
    });
    if (error) {
      setDelegates((prev) =>
        prev.map((d) => (d.id === delegate.id ? { ...d, boarded_status: !next } : d))
      );
      showToast('Update failed');
    }
  };

  const toggleCheckin = async (delegate: KpktDelegate) => {
    if (!verifiedPin) return;
    const next = !delegate.checked_in_status;
    setDelegates((prev) =>
      prev.map((d) => (d.id === delegate.id ? { ...d, checked_in_status: next } : d))
    );
    const { error } = await supabase.rpc('kpkt_crew_toggle_checkin', {
      input_pin: verifiedPin,
      delegate_id: delegate.id,
      new_status: next,
    });
    if (error) {
      setDelegates((prev) =>
        prev.map((d) => (d.id === delegate.id ? { ...d, checked_in_status: !next } : d))
      );
      showToast('Check-in update failed');
    } else if (next && delegate.room_id) {
      setRooms((prev) =>
        prev.map((r) => (r.id === delegate.room_id ? { ...r, status: 'checked_in' } : r))
      );
    }
  };

  const updateVehicleStatus = async (vehicle: KpktVehicle, status: VehicleStatus) => {
    if (!verifiedPin) return;
    const prevStatus = vehicle.status;
    setVehicles((prev) => prev.map((v) => (v.id === vehicle.id ? { ...v, status } : v)));
    const { error } = await supabase.rpc('kpkt_crew_set_vehicle_status', {
      input_pin: verifiedPin,
      vehicle_id: vehicle.id,
      new_status: status,
    });
    if (error) {
      setVehicles((prev) => prev.map((v) => (v.id === vehicle.id ? { ...v, status: prevStatus } : v)));
      showToast('Failed to update status');
    } else {
      showToast(`${vehicle.code} → ${VEHICLE_STATUS_META[status].label}`);
    }
  };

  // PIN GATE
  if (!verifiedPin) {
    return (
      <div className="min-h-screen bg-[#07101F] text-slate-100 flex items-center justify-center p-4">
        <div className="w-full max-w-sm rounded-3xl border border-amber-400/25 bg-[#0D182C] p-6 shadow-2xl">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-400/15 text-amber-400 border border-amber-400/30">
            <KeyRound className="h-6 w-6" />
          </div>
          <h1 className="text-center text-xl font-black text-white">KPKT Crew / AJK Ops</h1>
          <p className="mt-1 text-center text-xs text-slate-400">
            Enter the operations PIN to access vehicle roll-call &amp; check-in.
          </p>

          <form onSubmit={handlePinSubmit} className="mt-5 space-y-3">
            <input
              type="password"
              inputMode="numeric"
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              placeholder="Enter PIN"
              autoFocus
              className="w-full rounded-xl border border-white/15 bg-slate-950/70 px-4 py-3 text-center text-lg font-bold tracking-[0.35em] text-white placeholder:tracking-normal placeholder:text-slate-500 focus:border-amber-400/60 focus:outline-none"
            />
            {authError && (
              <p className="flex items-center justify-center gap-1.5 text-xs text-rose-300">
                <ShieldAlert className="h-3.5 w-3.5" />
                {authError}
              </p>
            )}
            <button
              type="submit"
              disabled={verifying}
              className="w-full rounded-xl bg-amber-400 py-3 text-sm font-black text-slate-950 hover:bg-amber-300 disabled:opacity-60 transition cursor-pointer"
            >
              {verifying ? 'Verifying…' : 'Unlock Crew View'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#07101F] text-slate-100 pb-16">
      {/* Sticky Top Bar */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0A1426]/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-2 px-4 py-3">
          <div>
            <h1 className="text-sm font-black text-white">KPKT 2027 · Crew Ops</h1>
            <p className="text-[10px] font-semibold text-amber-300">
              {delegates.length} Delegates · {vehicles.length} Vehicles
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => fetchOps(verifiedPin)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-slate-200 hover:bg-white/10 cursor-pointer"
              aria-label="Refresh"
            >
              <RefreshCw className={`h-4 w-4 ${loadingOps ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-slate-200 hover:bg-white/10 cursor-pointer"
              aria-label="Lock"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Mode Switch */}
        <div className="mx-auto grid max-w-2xl grid-cols-2 gap-2 px-4 pb-3">
          <button
            type="button"
            onClick={() => setTab('boarding')}
            className={`inline-flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-black transition cursor-pointer ${
              tab === 'boarding'
                ? 'bg-amber-400 text-slate-950'
                : 'border border-white/10 bg-white/5 text-slate-300'
            }`}
          >
            <Bus className="h-4 w-4" />
            Boarding Roll-Call
          </button>
          <button
            type="button"
            onClick={() => setTab('checkin')}
            className={`inline-flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-black transition cursor-pointer ${
              tab === 'checkin'
                ? 'bg-amber-400 text-slate-950'
                : 'border border-white/10 bg-white/5 text-slate-300'
            }`}
          >
            <BedDouble className="h-4 w-4" />
            Room Check-In
          </button>
        </div>
      </header>

      {toast && (
        <div className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-full border border-amber-400/40 bg-slate-950/95 px-4 py-2 text-xs font-bold text-amber-300 shadow-2xl">
          {toast}
        </div>
      )}

      <main className="mx-auto max-w-2xl px-4 pt-4 space-y-4">
        {tab === 'boarding' ? (
          <>
            {/* Vehicle Selector */}
            <div className="flex gap-2 overflow-x-auto pb-1">
              {vehicles.map((v) => {
                const active = v.id === selectedVehicleId;
                const count = delegates.filter((d) => d.vehicle_id === v.id).length;
                const done = delegates.filter((d) => d.vehicle_id === v.id && d.boarded_status).length;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setSelectedVehicleId(v.id)}
                    className={`shrink-0 rounded-2xl border px-3.5 py-2.5 text-left transition cursor-pointer ${
                      active
                        ? 'border-amber-400 bg-amber-400/15 text-white'
                        : 'border-white/10 bg-[#0D182C] text-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-black">{v.code}</span>
                      {v.visibility === 'crew_only' && (
                        <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[9px] font-bold text-rose-300">
                          CREW
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-slate-400 mt-0.5">
                      {done}/{count} boarded
                    </div>
                  </button>
                );
              })}
            </div>

            {selectedVehicle && (
              <>
                {/* Selected Vehicle Card & Status Switcher */}
                <div className="rounded-3xl border border-white/10 bg-[#0D182C] p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-amber-300">{selectedVehicle.code}</p>
                      <h2 className="text-lg font-black text-white">{selectedVehicle.label}</h2>
                      <p className="text-xs text-slate-400">
                        Plate: <span className="text-slate-200 font-semibold">{selectedVehicle.plate_number || 'TBA'}</span> · Driver:{' '}
                        <span className="text-slate-200 font-semibold">{selectedVehicle.driver_name}</span>
                      </p>
                    </div>
                    <div className="text-right">
                      <div className="text-2xl font-black text-amber-400">
                        {boardedCount}/{vehiclePassengers.length}
                      </div>
                      <div className="text-[10px] font-bold uppercase text-slate-400">Boarded</div>
                    </div>
                  </div>

                  {/* Progress Bar */}
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-900">
                    <div
                      className="h-full rounded-full bg-emerald-400 transition-all duration-300"
                      style={{
                        width:
                          vehiclePassengers.length > 0
                            ? `${Math.round((boardedCount / vehiclePassengers.length) * 100)}%`
                            : '0%',
                      }}
                    />
                  </div>

                  {/* Status Switcher */}
                  <div className="grid grid-cols-4 gap-1.5 pt-1">
                    {STATUS_ORDER.map((st) => {
                      const active = selectedVehicle.status === st;
                      return (
                        <button
                          key={st}
                          type="button"
                          onClick={() => updateVehicleStatus(selectedVehicle, st)}
                          className={`rounded-xl border py-2 text-[11px] font-black transition cursor-pointer ${
                            active
                              ? VEHICLE_STATUS_META[st].className
                              : 'border-white/10 bg-slate-950/50 text-slate-400 hover:bg-white/5'
                          }`}
                        >
                          {VEHICLE_STATUS_META[st].label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Passenger Checklist */}
                <div className="space-y-2">
                  {vehiclePassengers.length === 0 ? (
                    <div className="rounded-2xl border border-white/10 bg-[#0D182C] p-6 text-center text-xs text-slate-400">
                      No delegates assigned to {selectedVehicle.code} yet.
                    </div>
                  ) : (
                    vehiclePassengers.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => toggleBoarded(p)}
                        className={`w-full rounded-2xl border p-4 text-left flex items-center justify-between gap-3 transition cursor-pointer ${
                          p.boarded_status
                            ? 'border-emerald-400/40 bg-emerald-500/15'
                            : 'border-white/10 bg-[#0D182C] hover:bg-white/[0.04]'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-black text-white truncate">{p.full_name}</p>
                          <p className="text-xs text-slate-400 truncate">
                            {p.title_role || p.group_type.toUpperCase()}
                            {p.organization ? ` · ${p.organization}` : ''}
                          </p>
                        </div>
                        <div
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 transition ${
                            p.boarded_status
                              ? 'border-emerald-400 bg-emerald-400 text-slate-950'
                              : 'border-white/20 bg-slate-950/60 text-transparent'
                          }`}
                        >
                          <Check className="h-5 w-5 stroke-[3]" />
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </>
            )}
          </>
        ) : (
          /* ROOM CHECK-IN TAB */
          <div className="space-y-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search delegate name or last 4 phone digits…"
                className="w-full rounded-xl border border-white/15 bg-[#0D182C] py-3 pl-10 pr-3 text-sm text-white placeholder:text-slate-500 focus:border-amber-400/60 focus:outline-none"
              />
            </div>

            <div className="space-y-2">
              {filteredCheckinDelegates.length === 0 ? (
                <div className="rounded-2xl border border-white/10 bg-[#0D182C] p-6 text-center text-xs text-slate-400">
                  No matching delegates found.
                </div>
              ) : (
                filteredCheckinDelegates.map((d) => {
                  const room = d.room_id ? roomMap.get(d.room_id) : undefined;
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => toggleCheckin(d)}
                      className={`w-full rounded-2xl border p-4 text-left flex items-center justify-between gap-3 transition cursor-pointer ${
                        d.checked_in_status
                          ? 'border-emerald-400/40 bg-emerald-500/15'
                          : 'border-white/10 bg-[#0D182C] hover:bg-white/[0.04]'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-black text-white truncate">{d.full_name}</p>
                        <p className="text-xs text-amber-300 font-semibold mt-0.5">
                          {room
                            ? `${room.room_number ? `Room ${room.room_number}` : room.room_code} · ${room.room_type}`
                            : 'No room assigned yet'}
                        </p>
                      </div>
                      <span
                        className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-black ${
                          d.checked_in_status
                            ? 'bg-emerald-400 text-slate-950'
                            : 'border border-white/15 bg-slate-950/60 text-slate-300'
                        }`}
                      >
                        <UserCheck className="h-3.5 w-3.5" />
                        {d.checked_in_status ? 'Checked In' : 'Check In'}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
