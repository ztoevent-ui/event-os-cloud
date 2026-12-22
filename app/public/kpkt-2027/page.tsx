'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  BedDouble,
  Bus,
  CalendarDays,
  CheckCircle2,
  Download,
  FileText,
  MapPin,
  Megaphone,
  MessageCircle,
  Phone,
  Search,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Utensils,
} from 'lucide-react';
import { supabase } from '@/lib/supabaseClient';
import {
  type KpktAnnouncement,
  type KpktContact,
  type KpktItineraryItem,
  type KpktLookupResult,
  VEHICLE_STATUS_META,
  buildTelUrl,
  buildWhatsAppUrl,
} from '@/lib/kpkt2027';

const DAY_TABS: Array<{ day: 1 | 2 | 3; label: string; date: string; bm: string }> = [
  { day: 1, label: 'Day 1', date: '4 Jan 2027', bm: 'Ketibaan' },
  { day: 2, label: 'Day 2', date: '5 Jan 2027', bm: 'Lawatan & Gala' },
  { day: 3, label: 'Day 3', date: '6 Jan 2027', bm: 'Perlepasan' },
];

export default function KpktPublicPortalPage() {
  const [announcements, setAnnouncements] = useState<KpktAnnouncement[]>([]);
  const [itinerary, setItinerary] = useState<KpktItineraryItem[]>([]);
  const [contacts, setContacts] = useState<KpktContact[]>([]);
  const [bookletUrl, setBookletUrl] = useState<string>(
    process.env.NEXT_PUBLIC_KPKT_BOOKLET_URL || ''
  );
  const [bookletTitle, setBookletTitle] = useState<string>(
    'KPKT Bintulu 2027 Digital Booklet (PDF)'
  );
  const [activeDay, setActiveDay] = useState<1 | 2 | 3>(1);
  const [loading, setLoading] = useState(true);

  // Assignment lookup state
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [results, setResults] = useState<KpktLookupResult[]>([]);
  const [lookupError, setLookupError] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [annRes, itinRes, conRes, setRes] = await Promise.all([
          supabase
            .from('kpkt_announcements')
            .select('id, message, is_active, created_at')
            .eq('is_active', true)
            .order('created_at', { ascending: false })
            .limit(3),
          supabase
            .from('kpkt_itinerary')
            .select('id, day_number, event_date, start_time, end_time, title, venue, dress_code, description, sort_order')
            .order('day_number', { ascending: true })
            .order('sort_order', { ascending: true }),
          supabase
            .from('kpkt_contacts')
            .select('id, role_title, name, phone, category, sort_order')
            .order('sort_order', { ascending: true }),
          supabase.rpc('kpkt_get_public_settings'),
        ]);

        if (cancelled) return;
        if (annRes.data) setAnnouncements(annRes.data as KpktAnnouncement[]);
        if (itinRes.data) setItinerary(itinRes.data as KpktItineraryItem[]);
        if (conRes.data) setContacts(conRes.data as KpktContact[]);
        const settingRow = Array.isArray(setRes.data) ? setRes.data[0] : setRes.data;
        if (settingRow?.booklet_url) setBookletUrl(settingRow.booklet_url);
        if (settingRow?.booklet_title) setBookletTitle(settingRow.booklet_title);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const dayItems = useMemo(
    () => itinerary.filter((item) => item.day_number === activeDay),
    [itinerary, activeDay]
  );

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = query.trim();
    if (cleaned.length < 2) {
      setLookupError('Enter at least 2 characters of your name or last 4 phone digits.');
      return;
    }
    setLookupError('');
    setSearching(true);
    setHasSearched(true);

    try {
      const { data, error } = await supabase.rpc('kpkt_lookup_delegate', {
        query_text: cleaned,
      });
      if (error) {
        setLookupError('Lookup is temporarily unavailable. Please check with the secretariat desk.');
        setResults([]);
      } else {
        setResults((data ?? []) as KpktLookupResult[]);
      }
    } catch {
      setLookupError('Unable to reach server. Please check your connection.');
      setResults([]);
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#07101F] text-slate-100 pb-16">
      {/* Subtle Ambient Gold/Navy Glow */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-32 left-1/2 h-[360px] w-[700px] -translate-x-1/2 rounded-full bg-amber-400/10 blur-[110px]" />
        <div className="absolute bottom-0 right-0 h-[320px] w-[420px] rounded-full bg-sky-500/10 blur-[120px]" />
      </div>

      {/* Live Announcement Banner */}
      {announcements.length > 0 && (
        <div className="relative z-20 border-b border-amber-400/30 bg-amber-500/15 backdrop-blur-md">
          <div className="mx-auto flex max-w-2xl items-start gap-2.5 px-4 py-2.5 text-xs text-amber-100">
            <Megaphone className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <p className="leading-relaxed font-medium">{announcements[0].message}</p>
          </div>
        </div>
      )}

      <main className="relative z-10 mx-auto max-w-2xl px-4 pt-6 space-y-6">
        {/* Official Header */}
        <header className="rounded-3xl border border-amber-400/25 bg-gradient-to-br from-[#0F1D36] via-[#0B1629] to-[#081020] p-6 shadow-2xl">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/35 bg-amber-400/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-amber-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              Official Delegate Portal
            </div>
            <span className="text-[11px] font-semibold text-slate-400">EN / BM</span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white leading-tight">
            KPKT International Delegation
          </h1>
          <p className="mt-1.5 text-xs sm:text-sm text-amber-200/90 font-medium">
            Cultural Exchange, Technical Visit &amp; Gala Dinner Programme
          </p>

          <div className="mt-4 flex flex-wrap gap-3 text-xs text-slate-300">
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/5 px-2.5 py-1.5 border border-white/10">
              <CalendarDays className="h-3.5 w-3.5 text-amber-400" />
              4–6 January 2027
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/5 px-2.5 py-1.5 border border-white/10">
              <MapPin className="h-3.5 w-3.5 text-amber-400" />
              Imperial Hotel Bintulu
            </span>
          </div>
        </header>

        {/* 1. Find My Assignment Lookup */}
        <section className="rounded-3xl border border-white/10 bg-[#0D182C]/90 p-5 shadow-xl backdrop-blur-md">
          <div className="flex items-center gap-2 mb-1">
            <Sparkles className="h-4 w-4 text-amber-400" />
            <h2 className="text-base font-black text-white">Find My Assignment</h2>
          </div>
          <p className="text-xs text-slate-400 mb-4">
            Semak Bilik &amp; Kenderaan · Enter your <span className="text-slate-200 font-semibold">Full Name</span> or <span className="text-slate-200 font-semibold">Last 4 digits of phone</span>.
          </p>

          <form onSubmit={handleLookup} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="e.g. Ahmad or 9356"
                className="w-full rounded-xl border border-white/15 bg-slate-950/70 py-3 pl-10 pr-3 text-sm text-white placeholder:text-slate-500 focus:border-amber-400/60 focus:outline-none focus:ring-2 focus:ring-amber-400/20"
              />
            </div>
            <button
              type="submit"
              disabled={searching}
              className="shrink-0 rounded-xl bg-amber-400 px-5 py-3 text-sm font-black text-slate-950 hover:bg-amber-300 disabled:opacity-60 transition cursor-pointer"
            >
              {searching ? 'Checking…' : 'Search'}
            </button>
          </form>

          {lookupError && (
            <p className="mt-3 rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
              {lookupError}
            </p>
          )}

          {hasSearched && !searching && !lookupError && results.length === 0 && (
            <div className="mt-4 rounded-2xl border border-white/10 bg-slate-950/50 p-4 text-center">
              <p className="text-sm font-semibold text-slate-200">No record found / Tiada rekod dijumpai</p>
              <p className="mt-1 text-xs text-slate-400">
                Please verify spelling or contact the Event Secretariat below.
              </p>
            </div>
          )}

          {results.length > 0 && (
            <div className="mt-4 space-y-4">
              {results.map((person) => {
                const vehicleMeta = person.vehicle_status
                  ? VEHICLE_STATUS_META[person.vehicle_status]
                  : null;
                const driverTel = buildTelUrl(person.vehicle_driver_phone);
                const driverWa = buildWhatsAppUrl(
                  person.vehicle_driver_phone,
                  `Salam / Hi ${person.vehicle_driver_name ?? 'Driver'}, I am ${person.full_name} (KPKT Delegation).`
                );

                return (
                  <div
                    key={person.id}
                    className="overflow-hidden rounded-2xl border border-amber-400/35 bg-gradient-to-b from-[#132340] to-[#0B1424] shadow-lg"
                  >
                    {/* Pass Header */}
                    <div className="flex items-start justify-between gap-3 border-b border-white/10 px-4 py-3.5 bg-amber-400/[0.06]">
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-widest text-amber-300">
                          {person.title_role || person.group_type.toUpperCase()}
                        </p>
                        <h3 className="text-lg font-black text-white leading-snug">
                          {person.full_name}
                        </h3>
                        {person.organization && (
                          <p className="text-xs text-slate-300 mt-0.5">{person.organization}</p>
                        )}
                      </div>
                      <span className="shrink-0 rounded-full border border-white/15 bg-slate-950/60 px-2.5 py-1 text-[10px] font-bold uppercase text-amber-200">
                        {person.group_type}
                      </span>
                    </div>

                    <div className="p-4 space-y-3">
                      {/* Room Card */}
                      <div className="rounded-xl border border-white/10 bg-slate-950/50 p-3.5">
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                            <BedDouble className="h-3.5 w-3.5 text-amber-400" />
                            Hotel Room / Bilik
                          </span>
                          {person.checked_in_status && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                              <CheckCircle2 className="h-3 w-3" /> Checked In
                            </span>
                          )}
                        </div>
                        {person.room_type ? (
                          <>
                            <p className="text-base font-black text-white">
                              {person.room_number ? `Room ${person.room_number}` : `Pending Assignment (${person.room_code})`}
                            </p>
                            <p className="text-xs text-slate-300">
                              {person.room_type}
                              {person.room_floor ? ` · Level ${person.room_floor}` : ''} · Imperial Hotel Bintulu
                            </p>
                            {person.room_type === 'Superior Twin' && (
                              <p className="mt-1.5 text-xs text-amber-200/90">
                                Roommate / Rakan Sebilik:{' '}
                                <span className="font-bold">
                                  {person.roommate_name || 'To be assigned'}
                                </span>
                              </p>
                            )}
                          </>
                        ) : (
                          <p className="text-xs text-slate-400">Room assignment pending at front desk.</p>
                        )}
                      </div>

                      {/* Vehicle Card */}
                      <div className="rounded-xl border border-white/10 bg-slate-950/50 p-3.5">
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                            <Bus className="h-3.5 w-3.5 text-amber-400" />
                            Vehicle / Kenderaan
                          </span>
                          {vehicleMeta && (
                            <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${vehicleMeta.className}`}>
                              {vehicleMeta.label}
                            </span>
                          )}
                        </div>
                        {person.vehicle_label ? (
                          <>
                            <p className="text-base font-black text-white">
                              {person.vehicle_label}{' '}
                              <span className="text-xs font-bold text-amber-300">
                                ({person.vehicle_code})
                              </span>
                            </p>
                            <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-300">
                              <span>
                                Plate: <strong className="text-white">{person.vehicle_plate || 'TBA'}</strong>
                              </span>
                              <span>
                                Driver: <strong className="text-white">{person.vehicle_driver_name || 'TBA'}</strong>
                              </span>
                            </div>
                            {(driverTel || driverWa) && (
                              <div className="mt-3 flex gap-2">
                                {driverTel && (
                                  <a
                                    href={driverTel}
                                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/5 py-2 text-xs font-bold text-white hover:bg-white/10 transition"
                                  >
                                    <Phone className="h-3.5 w-3.5 text-amber-400" />
                                    Call Driver
                                  </a>
                                )}
                                {driverWa && (
                                  <a
                                    href={driverWa}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-500 py-2 text-xs font-black text-slate-950 hover:bg-emerald-400 transition"
                                  >
                                    <MessageCircle className="h-3.5 w-3.5" />
                                    WhatsApp
                                  </a>
                                )}
                              </div>
                            )}
                          </>
                        ) : (
                          <p className="text-xs text-slate-400">Vehicle assignment pending / Belum ditetapkan.</p>
                        )}
                      </div>

                      {/* Dietary & Status Row */}
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300 pt-1">
                        <span className="inline-flex items-center gap-1.5">
                          <Utensils className="h-3.5 w-3.5 text-amber-400" />
                          Dietary: <strong className="text-white">{person.dietary_notes || 'Halal'}</strong>
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <UserCheck className="h-3.5 w-3.5 text-sky-400" />
                          {person.boarded_status ? 'Boarded / Telah Menaiki' : 'Not yet boarded'}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* 2. Interactive 3-Day Itinerary */}
        <section className="rounded-3xl border border-white/10 bg-[#0D182C]/90 p-5 shadow-xl backdrop-blur-md">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="text-base font-black text-white">Programme Schedule / Aturcara</h2>
            <span className="text-[11px] font-semibold text-amber-300">4–6 Jan 2027</span>
          </div>

          <div className="grid grid-cols-3 gap-2 mb-5">
            {DAY_TABS.map((t) => {
              const active = activeDay === t.day;
              return (
                <button
                  key={t.day}
                  type="button"
                  onClick={() => setActiveDay(t.day)}
                  className={`rounded-2xl border px-2 py-2.5 text-center transition cursor-pointer ${
                    active
                      ? 'border-amber-400 bg-amber-400 text-slate-950 shadow-lg shadow-amber-400/15'
                      : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/[0.07]'
                  }`}
                >
                  <div className="text-xs font-black">{t.label}</div>
                  <div className={`text-[10px] font-semibold ${active ? 'text-slate-900' : 'text-slate-400'}`}>
                    {t.date.replace(' 2027', '')}
                  </div>
                  <div className={`text-[9px] mt-0.5 ${active ? 'text-slate-800 font-bold' : 'text-slate-500'}`}>
                    {t.bm}
                  </div>
                </button>
              );
            })}
          </div>

          {loading ? (
            <p className="py-6 text-center text-xs text-slate-400">Loading itinerary…</p>
          ) : dayItems.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-400">
              Schedule for Day {activeDay} will be updated shortly.
            </p>
          ) : (
            <div className="space-y-3">
              {dayItems.map((item) => (
                <div
                  key={item.id}
                  className="rounded-2xl border border-white/10 bg-slate-950/50 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                    <span className="rounded-lg bg-amber-400/15 px-2.5 py-0.5 text-[11px] font-black text-amber-300">
                      {item.start_time} – {item.end_time}
                    </span>
                    {item.dress_code && (
                      <span className="rounded-lg border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] font-semibold text-slate-300">
                        {item.dress_code}
                      </span>
                    )}
                  </div>
                  <h3 className="text-sm font-bold text-white leading-snug">{item.title}</h3>
                  <p className="mt-1 inline-flex items-center gap-1 text-xs text-slate-400">
                    <MapPin className="h-3 w-3 text-amber-400 shrink-0" />
                    {item.venue}
                  </p>
                  {item.description && (
                    <p className="mt-1.5 text-xs text-slate-400 leading-relaxed">
                      {item.description}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 3. Digital Booklet PDF */}
        <section className="rounded-3xl border border-amber-400/25 bg-gradient-to-r from-[#12203A] to-[#0D182C] p-5 shadow-xl">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-400/15 text-amber-400 border border-amber-400/30">
              <FileText className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-black text-white">Digital Booklet / Buku Program</h2>
              <p className="text-xs text-slate-300 mt-0.5">{bookletTitle}</p>
              {bookletUrl ? (
                <a
                  href={bookletUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 inline-flex items-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 text-xs font-black text-slate-950 hover:bg-amber-300 transition"
                >
                  <Download className="h-4 w-4" />
                  View / Download PDF
                </a>
              ) : (
                <p className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-[11px] font-semibold text-slate-400">
                  Official PDF will be published here prior to arrival.
                </p>
              )}
            </div>
          </div>
        </section>

        {/* 4. Quick Contacts */}
        <section className="rounded-3xl border border-white/10 bg-[#0D182C]/90 p-5 shadow-xl backdrop-blur-md">
          <h2 className="text-base font-black text-white mb-1">Quick Contacts / Hubungi Kami</h2>
          <p className="text-xs text-slate-400 mb-4">Secretariat, Hotel &amp; Emergency Lines</p>

          <div className="space-y-2.5">
            {contacts.map((c) => {
              const tel = buildTelUrl(c.phone);
              const wa = buildWhatsAppUrl(
                c.phone,
                `Salam / Hi ${c.name}, I am contacting from KPKT Delegation Bintulu 2027.`
              );
              const isEmergency = c.category === 'emergency';

              return (
                <div
                  key={c.id}
                  className={`rounded-2xl border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    isEmergency
                      ? 'border-rose-400/35 bg-rose-500/10'
                      : 'border-white/10 bg-slate-950/50'
                  }`}
                >
                  <div>
                    <p className={`text-[10px] font-bold uppercase tracking-wider ${isEmergency ? 'text-rose-300' : 'text-amber-300'}`}>
                      {c.role_title}
                    </p>
                    <p className="text-sm font-black text-white">{c.name}</p>
                    <p className="text-xs text-slate-400">{c.phone || 'Contact via secretariat desk'}</p>
                  </div>

                  {(tel || wa) && (
                    <div className="flex gap-2 shrink-0">
                      {tel && (
                        <a
                          href={tel}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-bold text-white hover:bg-white/10 transition"
                        >
                          <Phone className="h-3.5 w-3.5 text-amber-400" />
                          Call
                        </a>
                      )}
                      {wa && (
                        <a
                          href={wa}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-black text-slate-950 hover:bg-emerald-400 transition"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          WhatsApp
                        </a>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        <footer className="pt-2 text-center text-[11px] text-slate-500">
          KPKT Bintulu 2027 · Managed by Zero To One Event OS
        </footer>
      </main>
    </div>
  );
}
