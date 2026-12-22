export type VehicleCategory = 'vip' | 'ajk' | 'bus' | 'crew';
export type VehicleVisibility = 'public' | 'crew_only';
export type VehicleStatus = 'standby' | 'boarding' | 'departed' | 'arrived';
export type RoomType = 'Superior King' | 'Superior Twin';
export type RoomStatus = 'pending' | 'assigned' | 'checked_in';
export type DelegateGroup = 'vip' | 'ajk' | 'delegate' | 'crew';
export type ContactCategory = 'command' | 'hotel' | 'transport' | 'emergency';

export interface KpktVehicle {
  id: string;
  code: string;
  label: string;
  category: VehicleCategory;
  plate_number: string | null;
  driver_name: string;
  driver_phone: string;
  provider: string;
  capacity: number;
  visibility: VehicleVisibility;
  status: VehicleStatus;
  sort_order: number;
}

export interface KpktRoom {
  id: string;
  room_code: string;
  room_number: string | null;
  room_type: RoomType;
  floor: string | null;
  status: RoomStatus;
  notes: string | null;
  sort_order: number;
}

export interface KpktDelegate {
  id: string;
  full_name: string;
  title_role: string | null;
  organization: string | null;
  phone: string | null;
  phone_last4: string | null;
  group_type: DelegateGroup;
  room_id: string | null;
  vehicle_id: string | null;
  dietary_notes: string | null;
  boarded_status: boolean;
  checked_in_status: boolean;
}

export interface KpktItineraryItem {
  id: string;
  day_number: 1 | 2 | 3;
  event_date: string;
  start_time: string;
  end_time: string;
  title: string;
  venue: string;
  dress_code: string | null;
  description: string | null;
  sort_order: number;
}

export interface KpktAnnouncement {
  id: string;
  message: string;
  is_active: boolean;
  created_at: string;
}

export interface KpktContact {
  id: string;
  role_title: string;
  name: string;
  phone: string;
  category: ContactCategory;
  sort_order: number;
}

export interface KpktLookupResult {
  id: string;
  full_name: string;
  title_role: string | null;
  organization: string | null;
  group_type: DelegateGroup;
  dietary_notes: string | null;
  checked_in_status: boolean;
  boarded_status: boolean;
  room_code: string | null;
  room_number: string | null;
  room_type: RoomType | null;
  room_floor: string | null;
  room_status: RoomStatus | null;
  roommate_name: string | null;
  vehicle_code: string | null;
  vehicle_label: string | null;
  vehicle_plate: string | null;
  vehicle_driver_name: string | null;
  vehicle_driver_phone: string | null;
  vehicle_status: VehicleStatus | null;
}

export const KPKT_LPO_INFO = {
  lpoNumber: 'LO260178611254',
  contractValue: 150000,
  deliveryDeadline: '06 Jan 2027',
  invoiceDeadline: '11 Jan 2027',
  eperolehanFeeRate: 0.08,
  eperolehanFeeAmount: 12000,
  netPayout: 138000,
};

export const VEHICLE_STATUS_META: Record<
  VehicleStatus,
  { label: string; bm: string; className: string }
> = {
  standby: {
    label: 'Standby',
    bm: 'Sedia',
    className: 'bg-slate-500/20 text-slate-200 border-slate-400/30',
  },
  boarding: {
    label: 'Boarding',
    bm: 'Sedang Menaiki',
    className: 'bg-amber-500/20 text-amber-300 border-amber-400/40',
  },
  departed: {
    label: 'Departed',
    bm: 'Telah Berlepas',
    className: 'bg-sky-500/20 text-sky-300 border-sky-400/40',
  },
  arrived: {
    label: 'Arrived',
    bm: 'Telah Tiba',
    className: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40',
  },
};

export function sanitizePhone(phone: string | null | undefined): string {
  return (phone ?? '').replace(/\D/g, '');
}

export function buildTelUrl(phone: string | null | undefined): string | null {
  const digits = sanitizePhone(phone);
  if (!digits) return null;
  if (digits === '999') return 'tel:999';
  return `tel:+${digits.startsWith('60') ? digits : digits.startsWith('0') ? '6' + digits : digits}`;
}

export function buildWhatsAppUrl(
  phone: string | null | undefined,
  text?: string
): string | null {
  const digits = sanitizePhone(phone);
  if (!digits || digits === '999' || digits.length < 8) return null;
  const normalized = digits.startsWith('60')
    ? digits
    : digits.startsWith('0')
      ? `6${digits}`
      : digits;
  const suffix = text ? `?text=${encodeURIComponent(text)}` : '';
  return `https://wa.me/${normalized}${suffix}`;
}

export function formatRM(value: number): string {
  return `RM ${value.toLocaleString('en-MY', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function downloadCsv(filename: string, headers: string[], rows: Array<Array<string | number | boolean | null | undefined>>) {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => r.map(escapeCsvCell).join(',')),
  ];
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
