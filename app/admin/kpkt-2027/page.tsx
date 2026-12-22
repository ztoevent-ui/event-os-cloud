'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  BedDouble,
  Bus,
  CalendarDays,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Lock,
  Megaphone,
  Plus,
  Receipt,
  RefreshCw,
  Save,
  Settings,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { supabase } from '@/lib/supabaseClient';
import {
  type ContactCategory,
  type DelegateGroup,
  KPKT_LPO_INFO,
  type KpktAnnouncement,
  type KpktContact,
  type KpktDelegate,
  type KpktItineraryItem,
  type KpktRoom,
  type KpktVehicle,
  type RoomStatus,
  VEHICLE_STATUS_META,
  type VehicleStatus,
  downloadCsv,
  formatRM,
} from '@/lib/kpkt2027';

type AccessState = 'checking' | 'no-session' | 'no-admin' | 'ready';
type AdminTab = 'delegates' | 'rooms' | 'fleet' | 'itinerary' | 'settings';

function parseCsvLines(raw: string): Array<{
  full_name: string;
  title_role: string | null;
  organization: string | null;
  phone: string | null;
  group_type: DelegateGroup;
  dietary_notes: string;
}> {
  const rows = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (rows.length === 0) return [];

  const splitRow = (line: string) => {
    const delim = line.includes('\t') ? '\t' : ',';
    const out: string[] = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === delim && !inQuotes) {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  };

  const firstCells = splitRow(rows[0]).map((c) => c.toLowerCase());
  const looksLikeHeader = firstCells.some(
    (c) => c.includes('name') || c.includes('nama') || c.includes('phone') || c.includes('role')
  );
  const dataRows = looksLikeHeader ? rows.slice(1) : rows;

  const validGroups: DelegateGroup[] = ['vip', 'ajk', 'delegate', 'crew'];
  return dataRows
    .map((line) => {
      const [name, role, org, phone, groupRaw, dietary] = splitRow(line);
      if (!name) return null;
      const g = (groupRaw ?? 'delegate').toLowerCase() as DelegateGroup;
      return {
        full_name: name,
        title_role: role || null,
        organization: org || null,
        phone: phone || null,
        group_type: validGroups.includes(g) ? g : 'delegate',
        dietary_notes: dietary || 'Halal',
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);
}

export default function KpktAdminPage() {
  const [access, setAccess] = useState<AccessState>('checking');
  const [activeTab, setActiveTab] = useState<AdminTab>('delegates');
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [vehicles, setVehicles] = useState<KpktVehicle[]>([]);
  const [rooms, setRooms] = useState<KpktRoom[]>([]);
  const [delegates, setDelegates] = useState<KpktDelegate[]>([]);
  const [itinerary, setItinerary] = useState<KpktItineraryItem[]>([]);
  const [announcements, setAnnouncements] = useState<KpktAnnouncement[]>([]);
  const [contacts, setContacts] = useState<KpktContact[]>([]);

  // Settings
  const [bookletUrl, setBookletUrl] = useState('');
  const [bookletTitle, setBookletTitle] = useState('KPKT Bintulu 2027 Digital Booklet (PDF)');
  const [crewPin, setCrewPin] = useState('2027');

  // Forms
  const [importText, setImportText] = useState('');
  const [importing, setImporting] = useState(false);
  const [delegateSearch, setDelegateSearch] = useState('');
  const [newDelegate, setNewDelegate] = useState({
    full_name: '',
    title_role: '',
    organization: '',
    phone: '',
    group_type: 'delegate' as DelegateGroup,
    dietary_notes: 'Halal',
  });
  const [newAlert, setNewAlert] = useState('');
  const [newItin, setNewItin] = useState({
    day_number: 1 as 1 | 2 | 3,
    event_date: '2027-01-04',
    start_time: '09:00',
    end_time: '10:00',
    title: '',
    venue: 'Imperial Hotel Bintulu',
    dress_code: 'Smart Casual',
    description: '',
    sort_order: 10,
  });
  const [newContact, setNewContact] = useState({
    role_title: '',
    name: '',
    phone: '',
    category: 'command' as ContactCategory,
  });

  const flash = (text: string, type: 'ok' | 'err' = 'ok') => {
    setNotice({ type, text });
    window.setTimeout(() => setNotice(null), 3200);
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [vRes, rRes, dRes, iRes, aRes, cRes, sRes] = await Promise.all([
        supabase.from('kpkt_vehicles').select('*').order('sort_order', { ascending: true }),
        supabase.from('kpkt_rooms').select('*').order('sort_order', { ascending: true }),
        supabase.from('kpkt_delegates').select('*').order('full_name', { ascending: true }),
        supabase
          .from('kpkt_itinerary')
          .select('*')
          .order('day_number', { ascending: true })
          .order('sort_order', { ascending: true }),
        supabase.from('kpkt_announcements').select('*').order('created_at', { ascending: false }),
        supabase.from('kpkt_contacts').select('*').order('sort_order', { ascending: true }),
        supabase.from('kpkt_settings').select('*').eq('id', 'default').maybeSingle(),
      ]);

      if (vRes.data) setVehicles(vRes.data as KpktVehicle[]);
      if (rRes.data) setRooms(rRes.data as KpktRoom[]);
      if (dRes.data) setDelegates(dRes.data as KpktDelegate[]);
      if (iRes.data) setItinerary(iRes.data as KpktItineraryItem[]);
      if (aRes.data) setAnnouncements(aRes.data as KpktAnnouncement[]);
      if (cRes.data) setContacts(cRes.data as KpktContact[]);
      if (sRes.data) {
        setBookletUrl(sRes.data.booklet_url ?? '');
        setBookletTitle(sRes.data.booklet_title ?? 'KPKT Bintulu 2027 Digital Booklet (PDF)');
        setCrewPin(sRes.data.crew_pin ?? '2027');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (!session) {
          setAccess('no-session');
          return;
        }
        const { data: prof } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', session.user.id)
          .maybeSingle();
        const role = String(prof?.role ?? '').toLowerCase();
        if (!['admin', 'super_admin'].includes(role)) {
          setAccess('no-admin');
          return;
        }
        setAccess('ready');
        await loadAll();
      } catch {
        setAccess('no-session');
      }
    })();
  }, [loadAll]);

  const filteredDelegates = useMemo(() => {
    const q = delegateSearch.trim().toLowerCase();
    if (!q) return delegates;
    return delegates.filter(
      (d) =>
        d.full_name.toLowerCase().includes(q) ||
        (d.organization ?? '').toLowerCase().includes(q) ||
        (d.phone ?? '').includes(q)
    );
  }, [delegates, delegateSearch]);

  const roomStats = useMemo(() => {
    const king = rooms.filter((r) => r.room_type === 'Superior King').length;
    const twin = rooms.filter((r) => r.room_type === 'Superior Twin').length;
    const numbered = rooms.filter((r) => !!r.room_number?.trim()).length;
    return { king, twin, numbered, total: rooms.length };
  }, [rooms]);

  // ── DELEGATES ACTIONS ─────────────────────────────────────────
  const handleAddDelegate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDelegate.full_name.trim()) return;
    const { data, error } = await supabase
      .from('kpkt_delegates')
      .insert({
        full_name: newDelegate.full_name.trim(),
        title_role: newDelegate.title_role.trim() || null,
        organization: newDelegate.organization.trim() || null,
        phone: newDelegate.phone.trim() || null,
        group_type: newDelegate.group_type,
        dietary_notes: newDelegate.dietary_notes.trim() || 'Halal',
      })
      .select()
      .single();
    if (error) return flash(error.message, 'err');
    setDelegates((prev) =>
      [...prev, data as KpktDelegate].sort((a, b) => a.full_name.localeCompare(b.full_name))
    );
    setNewDelegate({
      full_name: '',
      title_role: '',
      organization: '',
      phone: '',
      group_type: 'delegate',
      dietary_notes: 'Halal',
    });
    flash('Delegate added');
  };

  const handleBulkImport = async () => {
    const parsed = parseCsvLines(importText);
    if (parsed.length === 0) return flash('No valid rows detected in CSV/TSV text', 'err');
    setImporting(true);
    try {
      const { data, error } = await supabase.from('kpkt_delegates').insert(parsed).select();
      if (error) return flash(error.message, 'err');
      setDelegates((prev) =>
        [...prev, ...((data ?? []) as KpktDelegate[])].sort((a, b) =>
          a.full_name.localeCompare(b.full_name)
        )
      );
      setImportText('');
      flash(`Imported ${data?.length ?? parsed.length} delegates`);
    } finally {
      setImporting(false);
    }
  };

  const handleCsvFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setImportText(String(reader.result ?? ''));
      flash(`Loaded ${file.name} — review and click Import`);
    };
    reader.readAsText(file);
  };

  const handleDeleteDelegate = async (id: string) => {
    const { error } = await supabase.from('kpkt_delegates').delete().eq('id', id);
    if (error) return flash(error.message, 'err');
    setDelegates((prev) => prev.filter((d) => d.id !== id));
    flash('Delegate removed');
  };

  // ── ROOMING ACTIONS ───────────────────────────────────────────
  const handleRoomUpdate = async (roomId: string, patch: Partial<KpktRoom>) => {
    setRooms((prev) => prev.map((r) => (r.id === roomId ? { ...r, ...patch } : r)));
    const { error } = await supabase.from('kpkt_rooms').update(patch).eq('id', roomId);
    if (error) {
      flash(error.message, 'err');
      await loadAll();
    }
  };

  const handleAssignDelegateToRoom = async (room: KpktRoom, slotIdx: 0 | 1, delegateId: string) => {
    const occupants = delegates.filter((d) => d.room_id === room.id);
    const previousOccupant = occupants[slotIdx];

    if (previousOccupant && previousOccupant.id !== delegateId) {
      await supabase.from('kpkt_delegates').update({ room_id: null }).eq('id', previousOccupant.id);
    }
    if (delegateId) {
      const { error } = await supabase
        .from('kpkt_delegates')
        .update({ room_id: room.id })
        .eq('id', delegateId);
      if (error) return flash(error.message, 'err');
      if (room.status === 'pending') {
        await supabase.from('kpkt_rooms').update({ status: 'assigned' }).eq('id', room.id);
      }
    }
    await loadAll();
  };

  const handleExportRoomingCsv = () => {
    const headers = [
      'Slot Code',
      'Room Number',
      'Room Type',
      'Floor',
      'Status',
      'Guest 1 Name',
      'Guest 1 Role',
      'Guest 1 Phone',
      'Guest 2 Name',
      'Guest 2 Role',
      'Guest 2 Phone',
      'Dietary Notes',
      'Notes',
    ];
    const rows = rooms.map((r) => {
      const occ = delegates.filter((d) => d.room_id === r.id);
      const g1 = occ[0];
      const g2 = occ[1];
      const dietary = [g1?.dietary_notes, g2?.dietary_notes].filter(Boolean).join(' / ');
      return [
        r.room_code,
        r.room_number ?? 'TBA',
        r.room_type,
        r.floor ?? '',
        r.status,
        g1?.full_name ?? '',
        g1?.title_role ?? '',
        g1?.phone ?? '',
        g2?.full_name ?? '',
        g2?.title_role ?? '',
        g2?.phone ?? '',
        dietary,
        r.notes ?? '',
      ];
    });
    downloadCsv('KPKT_2027_Imperial_Hotel_Rooming_List.csv', headers, rows);
    flash('Exported clean rooming list CSV');
  };

  // ── FLEET ACTIONS ─────────────────────────────────────────────
  const handleVehicleUpdate = async (vehicleId: string, patch: Partial<KpktVehicle>) => {
    setVehicles((prev) => prev.map((v) => (v.id === vehicleId ? { ...v, ...patch } : v)));
    const { error } = await supabase.from('kpkt_vehicles').update(patch).eq('id', vehicleId);
    if (error) {
      flash(error.message, 'err');
      await loadAll();
    }
  };

  const handleAssignVehicle = async (delegateId: string, vehicleId: string | null) => {
    setDelegates((prev) =>
      prev.map((d) => (d.id === delegateId ? { ...d, vehicle_id: vehicleId } : d))
    );
    const { error } = await supabase
      .from('kpkt_delegates')
      .update({ vehicle_id: vehicleId })
      .eq('id', delegateId);
    if (error) {
      flash(error.message, 'err');
      await loadAll();
    }
  };

  // ── ITINERARY & ALERTS ────────────────────────────────────────
  const handleAddItin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItin.title.trim()) return;
    const { data, error } = await supabase.from('kpkt_itinerary').insert(newItin).select().single();
    if (error) return flash(error.message, 'err');
    setItinerary((prev) =>
      [...prev, data as KpktItineraryItem].sort(
        (a, b) => a.day_number - b.day_number || a.sort_order - b.sort_order
      )
    );
    setNewItin({ ...newItin, title: '', description: '' });
    flash('Itinerary item added');
  };

  const handleDeleteItin = async (id: string) => {
    const { error } = await supabase.from('kpkt_itinerary').delete().eq('id', id);
    if (error) return flash(error.message, 'err');
    setItinerary((prev) => prev.filter((i) => i.id !== id));
    flash('Item deleted');
  };

  const handlePushAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAlert.trim()) return;
    const { data, error } = await supabase
      .from('kpkt_announcements')
      .insert({ message: newAlert.trim(), is_active: true })
      .select()
      .single();
    if (error) return flash(error.message, 'err');
    setAnnouncements((prev) => [data as KpktAnnouncement, ...prev]);
    setNewAlert('');
    flash('Live announcement pushed to /public/kpkt-2027');
  };

  const handleToggleAlert = async (a: KpktAnnouncement) => {
    const next = !a.is_active;
    setAnnouncements((prev) => prev.map((x) => (x.id === a.id ? { ...x, is_active: next } : x)));
    const { error } = await supabase
      .from('kpkt_announcements')
      .update({ is_active: next })
      .eq('id', a.id);
    if (error) flash(error.message, 'err');
  };

  // ── SETTINGS & CONTACTS ───────────────────────────────────────
  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const { error } = await supabase
      .from('kpkt_settings')
      .upsert({
        id: 'default',
        booklet_url: bookletUrl.trim() || null,
        booklet_title: bookletTitle.trim() || 'KPKT Bintulu 2027 Digital Booklet (PDF)',
        crew_pin: crewPin.trim() || '2027',
        updated_at: new Date().toISOString(),
      });
    if (error) return flash(error.message, 'err');
    flash('Settings saved');
  };

  const handleAddContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newContact.name.trim()) return;
    const { data, error } = await supabase
      .from('kpkt_contacts')
      .insert({ ...newContact, sort_order: contacts.length + 1 })
      .select()
      .single();
    if (error) return flash(error.message, 'err');
    setContacts((prev) => [...prev, data as KpktContact]);
    setNewContact({ role_title: '', name: '', phone: '', category: 'command' });
    flash('Contact added');
  };

  const handleDeleteContact = async (id: string) => {
    const { error } = await supabase.from('kpkt_contacts').delete().eq('id', id);
    if (error) return flash(error.message, 'err');
    setContacts((prev) => prev.filter((c) => c.id !== id));
  };

  // ── AUTH STATES ───────────────────────────────────────────────
  if (access === 'checking') {
    return (
      <div className="min-h-screen bg-[#07101F] text-slate-300 flex items-center justify-center text-sm">
        Checking admin session…
      </div>
    );
  }

  if (access !== 'ready') {
    return (
      <div className="min-h-screen bg-[#07101F] text-slate-100 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-3xl border border-white/10 bg-[#0D182C] p-8 text-center">
          <Lock className="mx-auto h-10 w-10 text-amber-400 mb-3" />
          <h1 className="text-xl font-black text-white">Admin Access Required</h1>
          <p className="mt-2 text-xs text-slate-400">
            {access === 'no-session'
              ? 'Please sign in with an administrator account to manage KPKT 2027 operations.'
              : 'Your account does not have admin privileges for this console.'}
          </p>
          <div className="mt-5 flex justify-center gap-3">
            <Link
              href="/auth"
              className="rounded-xl bg-amber-400 px-5 py-2.5 text-xs font-black text-slate-950 hover:bg-amber-300 transition"
            >
              Sign In
            </Link>
            <Link
              href="/public/kpkt-2027"
              className="rounded-xl border border-white/15 bg-white/5 px-5 py-2.5 text-xs font-bold text-white hover:bg-white/10 transition"
            >
              Public Portal
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#07101F] text-slate-100 pb-20">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0A1426]/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-5 py-3.5">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-amber-400">
              ZTO Event OS · Admin Command
            </p>
            <h1 className="text-lg font-black text-white">KPKT Bintulu 2027 Operations</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/public/kpkt-2027"
              target="_blank"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-bold text-slate-200 hover:bg-white/10"
            >
              Public Portal <ExternalLink className="h-3.5 w-3.5" />
            </Link>
            <Link
              href="/crew/kpkt-2027"
              target="_blank"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-bold text-slate-200 hover:bg-white/10"
            >
              Crew View <ExternalLink className="h-3.5 w-3.5" />
            </Link>
            <button
              type="button"
              onClick={loadAll}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-bold text-slate-200 hover:bg-white/10 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Sync
            </button>
          </div>
        </div>
      </header>

      {notice && (
        <div
          className={`fixed bottom-5 right-5 z-50 rounded-2xl border px-4 py-2.5 text-xs font-bold shadow-2xl ${
            notice.type === 'ok'
              ? 'border-emerald-400/40 bg-emerald-950/95 text-emerald-200'
              : 'border-rose-400/40 bg-rose-950/95 text-rose-200'
          }`}
        >
          {notice.text}
        </div>
      )}

      <main className="mx-auto max-w-7xl px-5 pt-6 space-y-6">
        {/* Internal LPO Compliance Tracker Widget */}
        <section className="rounded-3xl border border-amber-400/30 bg-gradient-to-r from-[#13213B] to-[#0D182C] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="inline-flex items-center gap-2 text-xs font-black uppercase tracking-wider text-amber-300">
              <Receipt className="h-4 w-4" />
              LPO Compliance Tracker (Internal Only)
            </div>
            <span className="rounded-full bg-amber-400/15 px-2.5 py-0.5 text-[10px] font-bold text-amber-200 border border-amber-400/30">
              ePerolehan Fee: 0.8% ({formatRM(KPKT_LPO_INFO.eperolehanFeeAmount)})
            </span>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl border border-white/10 bg-slate-950/45 p-3">
              <p className="text-[10px] font-bold uppercase text-slate-400">LPO Number</p>
              <p className="text-sm font-black text-white mt-0.5">{KPKT_LPO_INFO.lpoNumber}</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-slate-950/45 p-3">
              <p className="text-[10px] font-bold uppercase text-slate-400">Contract Value</p>
              <p className="text-sm font-black text-emerald-300 mt-0.5">
                {formatRM(KPKT_LPO_INFO.contractValue)}
              </p>
              <p className="text-[10px] text-slate-400">Net est: {formatRM(KPKT_LPO_INFO.netPayout)}</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-slate-950/45 p-3">
              <p className="text-[10px] font-bold uppercase text-slate-400">Delivery Deadline</p>
              <p className="text-sm font-black text-white mt-0.5">{KPKT_LPO_INFO.deliveryDeadline}</p>
            </div>
            <div className="rounded-2xl border border-amber-400/30 bg-amber-500/10 p-3">
              <p className="text-[10px] font-bold uppercase text-amber-200">Invoice Deadline (+5d)</p>
              <p className="text-sm font-black text-amber-300 mt-0.5">{KPKT_LPO_INFO.invoiceDeadline}</p>
            </div>
          </div>
        </section>

        {/* Admin Navigation Tabs */}
        <nav className="flex flex-wrap gap-2">
          {(
            [
              { id: 'delegates', label: `Delegates (${delegates.length})`, icon: Users },
              { id: 'rooms', label: `Rooming Matrix (${roomStats.total})`, icon: BedDouble },
              { id: 'fleet', label: `Fleet (${vehicles.length})`, icon: Bus },
              { id: 'itinerary', label: 'Itinerary & Alerts', icon: CalendarDays },
              { id: 'settings', label: 'Contacts & Booklet', icon: Settings },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-black transition cursor-pointer ${
                  active
                    ? 'bg-amber-400 text-slate-950'
                    : 'border border-white/10 bg-[#0D182C] text-slate-300 hover:bg-white/10'
                }`}
              >
                <Icon className="h-4 w-4" />
                {t.label}
              </button>
            );
          })}
        </nav>

        {/* 1. DELEGATES & BULK IMPORT */}
        {activeTab === 'delegates' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Bulk CSV Import */}
              <div className="rounded-3xl border border-white/10 bg-[#0D182C] p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-black text-white inline-flex items-center gap-2">
                    <FileSpreadsheet className="h-4 w-4 text-amber-400" />
                    CSV / Excel Bulk Import
                  </h2>
                  <label className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-[11px] font-bold text-slate-200 hover:bg-white/10 cursor-pointer">
                    <Upload className="h-3.5 w-3.5 text-amber-400" />
                    Upload .csv
                    <input type="file" accept=".csv,.tsv,.txt" onChange={handleCsvFileUpload} className="hidden" />
                  </label>
                </div>
                <p className="text-[11px] text-slate-400">
                  Columns: <code className="text-amber-200">full_name, title_role, organization, phone, group_type, dietary_notes</code> (comma or Excel tab separated)
                </p>
                <textarea
                  value={importText}
                  onChange={(e) => setImportText(e.target.value)}
                  rows={5}
                  placeholder={`full_name,title_role,organization,phone,group_type,dietary_notes\nDatuk Ahmad bin Ali,Head of Delegation,KPKT,0123456789,vip,Halal`}
                  className="w-full rounded-xl border border-white/15 bg-slate-950/70 p-3 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-amber-400/60 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={importing}
                  onClick={handleBulkImport}
                  className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-4 py-2 text-xs font-black text-slate-950 hover:bg-amber-300 disabled:opacity-60 cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5" />
                  {importing ? 'Importing…' : 'Import Delegates'}
                </button>
              </div>

              {/* Add Single Delegate */}
              <form onSubmit={handleAddDelegate} className="rounded-3xl border border-white/10 bg-[#0D182C] p-5 space-y-3">
                <h2 className="text-sm font-black text-white inline-flex items-center gap-2">
                  <Plus className="h-4 w-4 text-amber-400" />
                  Add Single Delegate
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    required
                    value={newDelegate.full_name}
                    onChange={(e) => setNewDelegate({ ...newDelegate, full_name: e.target.value })}
                    placeholder="Full Name *"
                    className="rounded-xl border border-white/15 bg-slate-950/70 px-3 py-2 text-xs text-white"
                  />
                  <input
                    value={newDelegate.title_role}
                    onChange={(e) => setNewDelegate({ ...newDelegate, title_role: e.target.value })}
                    placeholder="Title / Role (e.g. VVIP)"
                    className="rounded-xl border border-white/15 bg-slate-950/70 px-3 py-2 text-xs text-white"
                  />
                  <input
                    value={newDelegate.organization}
                    onChange={(e) => setNewDelegate({ ...newDelegate, organization: e.target.value })}
                    placeholder="Organization / Agency"
                    className="rounded-xl border border-white/15 bg-slate-950/70 px-3 py-2 text-xs text-white"
                  />
                  <input
                    value={newDelegate.phone}
                    onChange={(e) => setNewDelegate({ ...newDelegate, phone: e.target.value })}
                    placeholder="Phone (e.g. 0123456789)"
                    className="rounded-xl border border-white/15 bg-slate-950/70 px-3 py-2 text-xs text-white"
                  />
                  <select
                    value={newDelegate.group_type}
                    onChange={(e) =>
                      setNewDelegate({ ...newDelegate, group_type: e.target.value as DelegateGroup })
                    }
                    className="rounded-xl border border-white/15 bg-slate-950/70 px-3 py-2 text-xs text-white"
                  >
                    <option value="vip">VIP</option>
                    <option value="ajk">AJK KPKT</option>
                    <option value="delegate">Delegate</option>
                    <option value="crew">Crew</option>
                  </select>
                  <input
                    value={newDelegate.dietary_notes}
                    onChange={(e) => setNewDelegate({ ...newDelegate, dietary_notes: e.target.value })}
                    placeholder="Dietary (default Halal)"
                    className="rounded-xl border border-white/15 bg-slate-950/70 px-3 py-2 text-xs text-white"
                  />
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-black text-slate-950 hover:bg-emerald-400 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Delegate
                </button>
              </form>
            </div>

            {/* Delegate Table */}
            <div className="rounded-3xl border border-white/10 bg-[#0D182C] p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-black text-white">Official Delegate List</h2>
                <input
                  value={delegateSearch}
                  onChange={(e) => setDelegateSearch(e.target.value)}
                  placeholder="Filter by name, agency, phone…"
                  className="rounded-xl border border-white/15 bg-slate-950/70 px-3 py-1.5 text-xs text-white w-64"
                />
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/10 text-[10px] uppercase text-slate-400">
                    <tr>
                      <th className="py-2 pr-3">Name</th>
                      <th className="py-2 pr-3">Role / Agency</th>
                      <th className="py-2 pr-3">Group</th>
                      <th className="py-2 pr-3">Phone</th>
                      <th className="py-2 pr-3">Vehicle</th>
                      <th className="py-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {filteredDelegates.map((d) => (
                      <tr key={d.id} className="hover:bg-white/[0.02]">
                        <td className="py-2.5 pr-3 font-bold text-white">{d.full_name}</td>
                        <td className="py-2.5 pr-3 text-slate-300">
                          {d.title_role || '-'}
                          {d.organization ? ` · ${d.organization}` : ''}
                        </td>
                        <td className="py-2.5 pr-3 uppercase text-[10px] font-bold text-amber-300">
                          {d.group_type}
                        </td>
                        <td className="py-2.5 pr-3 text-slate-300">{d.phone || '-'}</td>
                        <td className="py-2.5 pr-3">
                          <select
                            value={d.vehicle_id ?? ''}
                            onChange={(e) => handleAssignVehicle(d.id, e.target.value || null)}
                            className="rounded-lg border border-white/10 bg-slate-950 px-2 py-1 text-[11px] text-slate-100"
                          >
                            <option value="">Unassigned</option>
                            {vehicles.map((v) => (
                              <option key={v.id} value={v.id}>
                                {v.code} · {v.label}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => handleDeleteDelegate(d.id)}
                            className="rounded-lg p-1.5 text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                    {filteredDelegates.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-6 text-center text-slate-400">
                          No delegates yet. Use CSV Import or Add Single Delegate above.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* 2. ROOMING MATRIX (38 ROOMS) */}
        {activeTab === 'rooms' && (
          <div className="rounded-3xl border border-white/10 bg-[#0D182C] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-black text-white">
                  Imperial Hotel Bintulu Rooming Matrix
                </h2>
                <p className="text-xs text-slate-400">
                  {roomStats.king} Superior King · {roomStats.twin} Superior Twin ·{' '}
                  {roomStats.numbered}/{roomStats.total} room numbers entered
                </p>
              </div>
              <button
                type="button"
                onClick={handleExportRoomingCsv}
                className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-4 py-2 text-xs font-black text-slate-950 hover:bg-amber-300 cursor-pointer"
              >
                <Download className="h-4 w-4" />
                Export Clean Rooming List (CSV)
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {rooms.map((room) => {
                const occupants = delegates.filter((d) => d.room_id === room.id);
                const maxSlots = room.room_type === 'Superior Twin' ? 2 : 1;

                return (
                  <div
                    key={room.id}
                    className="rounded-2xl border border-white/10 bg-slate-950/50 p-3.5 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="rounded-lg bg-white/10 px-2 py-0.5 text-[11px] font-black text-white">
                          {room.room_code}
                        </span>
                        <span className="text-xs font-bold text-amber-300">{room.room_type}</span>
                      </div>
                      <select
                        value={room.status}
                        onChange={(e) =>
                          handleRoomUpdate(room.id, { status: e.target.value as RoomStatus })
                        }
                        className="rounded-lg border border-white/10 bg-slate-900 px-2 py-1 text-[10px] font-bold text-slate-200"
                      >
                        <option value="pending">Pending</option>
                        <option value="assigned">Assigned</option>
                        <option value="checked_in">Checked In</option>
                      </select>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <input
                        defaultValue={room.room_number ?? ''}
                        onBlur={(e) =>
                          handleRoomUpdate(room.id, {
                            room_number: e.target.value.trim() || null,
                          })
                        }
                        placeholder="Hotel Room No."
                        className="rounded-lg border border-white/10 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                      />
                      <input
                        defaultValue={room.floor ?? ''}
                        onBlur={(e) =>
                          handleRoomUpdate(room.id, { floor: e.target.value.trim() || null })
                        }
                        placeholder="Floor / Level"
                        className="rounded-lg border border-white/10 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                      />
                    </div>

                    <div className="space-y-1.5">
                      {Array.from({ length: maxSlots }).map((_, slotIdx) => (
                        <select
                          key={slotIdx}
                          value={occupants[slotIdx]?.id ?? ''}
                          onChange={(e) =>
                            handleAssignDelegateToRoom(room, slotIdx as 0 | 1, e.target.value)
                          }
                          className="w-full rounded-lg border border-white/10 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100"
                        >
                          <option value="">— Assign Guest {slotIdx + 1} —</option>
                          {delegates.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.full_name} ({d.group_type.toUpperCase()})
                            </option>
                          ))}
                        </select>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 3. FLEET & DISPATCH */}
        {activeTab === 'fleet' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {vehicles.map((v) => {
              const assignedCount = delegates.filter((d) => d.vehicle_id === v.id).length;
              return (
                <div
                  key={v.id}
                  className="rounded-3xl border border-white/10 bg-[#0D182C] p-5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-black text-amber-300">{v.code}</span>
                        {v.visibility === 'crew_only' && (
                          <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[9px] font-bold text-rose-300">
                            CREW ONLY
                          </span>
                        )}
                      </div>
                      <h3 className="text-base font-black text-white">{v.label}</h3>
                      <p className="text-[11px] text-slate-400">
                        {v.provider} · {assignedCount}/{v.capacity} pax
                      </p>
                    </div>
                    <select
                      value={v.status}
                      onChange={(e) =>
                        handleVehicleUpdate(v.id, { status: e.target.value as VehicleStatus })
                      }
                      className={`rounded-lg border px-2 py-1 text-[11px] font-bold ${VEHICLE_STATUS_META[v.status].className}`}
                    >
                      <option value="standby">Standby</option>
                      <option value="boarding">Boarding</option>
                      <option value="departed">Departed</option>
                      <option value="arrived">Arrived</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      defaultValue={v.plate_number ?? ''}
                      onBlur={(e) =>
                        handleVehicleUpdate(v.id, { plate_number: e.target.value.trim() || null })
                      }
                      placeholder="Plate Number"
                      className="rounded-lg border border-white/15 bg-slate-950/70 px-2.5 py-1.5 text-xs text-white"
                    />
                    <input
                      defaultValue={v.driver_name}
                      onBlur={(e) =>
                        handleVehicleUpdate(v.id, { driver_name: e.target.value.trim() || 'TBD' })
                      }
                      placeholder="Driver Name"
                      className="rounded-lg border border-white/15 bg-slate-950/70 px-2.5 py-1.5 text-xs text-white"
                    />
                    <input
                      defaultValue={v.driver_phone}
                      onBlur={(e) =>
                        handleVehicleUpdate(v.id, { driver_phone: e.target.value.trim() })
                      }
                      placeholder="Driver Phone"
                      className="rounded-lg border border-white/15 bg-slate-950/70 px-2.5 py-1.5 text-xs text-white"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* 4. ITINERARY & LIVE ALERTS */}
        {activeTab === 'itinerary' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Live Announcement Editor */}
            <div className="rounded-3xl border border-white/10 bg-[#0D182C] p-5 space-y-4">
              <h2 className="text-sm font-black text-white inline-flex items-center gap-2">
                <Megaphone className="h-4 w-4 text-amber-400" />
                Live Banner Alerts → /public/kpkt-2027
              </h2>
              <form onSubmit={handlePushAlert} className="space-y-2.5">
                <textarea
                  value={newAlert}
                  onChange={(e) => setNewAlert(e.target.value)}
                  rows={3}
                  placeholder="Type urgent alert (e.g., Bus A boarding at Lobby at 08:15 sharp)…"
                  className="w-full rounded-xl border border-white/15 bg-slate-950/70 p-3 text-xs text-white"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-amber-400 px-4 py-2 text-xs font-black text-slate-950 hover:bg-amber-300 cursor-pointer"
                >
                  Push Live Alert
                </button>
              </form>
              <div className="space-y-2">
                {announcements.map((a) => (
                  <div
                    key={a.id}
                    className="flex items-start justify-between gap-3 rounded-xl border border-white/10 bg-slate-950/50 p-3"
                  >
                    <p className="text-xs text-slate-200 leading-relaxed">{a.message}</p>
                    <button
                      type="button"
                      onClick={() => handleToggleAlert(a)}
                      className={`shrink-0 rounded-lg px-2.5 py-1 text-[10px] font-bold cursor-pointer ${
                        a.is_active
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-white/10 text-slate-400'
                      }`}
                    >
                      {a.is_active ? 'Active' : 'Hidden'}
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Itinerary Editor */}
            <div className="rounded-3xl border border-white/10 bg-[#0D182C] p-5 space-y-4">
              <h2 className="text-sm font-black text-white">Add Schedule Item</h2>
              <form onSubmit={handleAddItin} className="grid grid-cols-2 gap-2.5">
                <select
                  value={newItin.day_number}
                  onChange={(e) => {
                    const day = Number(e.target.value) as 1 | 2 | 3;
                    const dateMap = { 1: '2027-01-04', 2: '2027-01-05', 3: '2027-01-06' };
                    setNewItin({ ...newItin, day_number: day, event_date: dateMap[day] });
                  }}
                  className="rounded-xl border border-white/15 bg-slate-950/70 px-3 py-2 text-xs text-white"
                >
                  <option value={1}>Day 1 (4 Jan)</option>
                  <option value={2}>Day 2 (5 Jan)</option>
                  <option value={3}>Day 3 (6 Jan)</option>
                </select>
                <input
                  value={newItin.dress_code}
                  onChange={(e) => setNewItin({ ...newItin, dress_code: e.target.value })}
                  placeholder="Dress Code"
                  className="rounded-xl border border-white/15 bg-slate-950/70 px-3 py-2 text-xs text-white"
                />
                <input
                  value={newItin.start_time}
                  onChange={(e) => setNewItin({ ...newItin, start_time: e.target.value })}
                  placeholder="Start (e.g. 09:00)"
                  className="rounded-xl border border-white/15 bg-slate-950/70 px-3 py-2 text-xs text-white"
                />
                <input
                  value={newItin.end_time}
                  onChange={(e) => setNewItin({ ...newItin, end_time: e.target.value })}
                  placeholder="End (e.g. 10:30)"
                  className="rounded-xl border border-white/15 bg-slate-950/70 px-3 py-2 text-xs text-white"
                />
                <input
                  required
                  value={newItin.title}
                  onChange={(e) => setNewItin({ ...newItin, title: e.target.value })}
                  placeholder="Session Title *"
                  className="col-span-2 rounded-xl border border-white/15 bg-slate-950/70 px-3 py-2 text-xs text-white"
                />
                <input
                  value={newItin.venue}
                  onChange={(e) => setNewItin({ ...newItin, venue: e.target.value })}
                  placeholder="Venue"
                  className="col-span-2 rounded-xl border border-white/15 bg-slate-950/70 px-3 py-2 text-xs text-white"
                />
                <button
                  type="submit"
                  className="col-span-2 rounded-xl bg-emerald-500 py-2 text-xs font-black text-slate-950 hover:bg-emerald-400 cursor-pointer"
                >
                  Add to Programme
                </button>
              </form>

              <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                {itinerary.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-start justify-between gap-2 rounded-xl border border-white/10 bg-slate-950/50 p-3"
                  >
                    <div>
                      <p className="text-[10px] font-bold text-amber-300">
                        Day {item.day_number} · {item.start_time}–{item.end_time}
                      </p>
                      <p className="text-xs font-bold text-white">{item.title}</p>
                      <p className="text-[11px] text-slate-400">{item.venue}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteItin(item.id)}
                      className="rounded-lg p-1.5 text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* 5. CONTACTS & BOOKLET SETTINGS */}
        {activeTab === 'settings' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <form onSubmit={handleSaveSettings} className="rounded-3xl border border-white/10 bg-[#0D182C] p-5 space-y-3">
              <h2 className="text-sm font-black text-white">Digital Booklet &amp; Crew PIN</h2>
              <div>
                <label className="text-[11px] font-bold text-slate-400">Booklet PDF URL</label>
                <input
                  value={bookletUrl}
                  onChange={(e) => setBookletUrl(e.target.value)}
                  placeholder="https://.../kpkt-2027-booklet.pdf"
                  className="mt-1 w-full rounded-xl border border-white/15 bg-slate-950/70 px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-400">Booklet Display Title</label>
                <input
                  value={bookletTitle}
                  onChange={(e) => setBookletTitle(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-white/15 bg-slate-950/70 px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-400">Crew Mobile View PIN</label>
                <input
                  value={crewPin}
                  onChange={(e) => setCrewPin(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-white/15 bg-slate-950/70 px-3 py-2 text-xs text-white font-mono"
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-4 py-2 text-xs font-black text-slate-950 hover:bg-amber-300 cursor-pointer"
              >
                <Save className="h-3.5 w-3.5" />
                Save Settings
              </button>
            </form>

            <div className="rounded-3xl border border-white/10 bg-[#0D182C] p-5 space-y-4">
              <h2 className="text-sm font-black text-white">Quick Contacts Directory</h2>
              <form onSubmit={handleAddContact} className="grid grid-cols-2 gap-2">
                <input
                  required
                  value={newContact.role_title}
                  onChange={(e) => setNewContact({ ...newContact, role_title: e.target.value })}
                  placeholder="Role Title *"
                  className="rounded-xl border border-white/15 bg-slate-950/70 px-3 py-2 text-xs text-white"
                />
                <input
                  required
                  value={newContact.name}
                  onChange={(e) => setNewContact({ ...newContact, name: e.target.value })}
                  placeholder="Name *"
                  className="rounded-xl border border-white/15 bg-slate-950/70 px-3 py-2 text-xs text-white"
                />
                <input
                  value={newContact.phone}
                  onChange={(e) => setNewContact({ ...newContact, phone: e.target.value })}
                  placeholder="Phone"
                  className="rounded-xl border border-white/15 bg-slate-950/70 px-3 py-2 text-xs text-white"
                />
                <select
                  value={newContact.category}
                  onChange={(e) =>
                    setNewContact({ ...newContact, category: e.target.value as ContactCategory })
                  }
                  className="rounded-xl border border-white/15 bg-slate-950/70 px-3 py-2 text-xs text-white"
                >
                  <option value="command">Command</option>
                  <option value="hotel">Hotel</option>
                  <option value="transport">Transport</option>
                  <option value="emergency">Emergency</option>
                </select>
                <button
                  type="submit"
                  className="col-span-2 rounded-xl bg-emerald-500 py-2 text-xs font-black text-slate-950 hover:bg-emerald-400 cursor-pointer"
                >
                  Add Contact
                </button>
              </form>

              <div className="space-y-2">
                {contacts.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-slate-950/50 p-3"
                  >
                    <div>
                      <p className="text-[10px] font-bold uppercase text-amber-300">{c.role_title}</p>
                      <p className="text-xs font-bold text-white">
                        {c.name} · <span className="text-slate-400 font-normal">{c.phone || 'TBD'}</span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteContact(c.id)}
                      className="rounded-lg p-1.5 text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
