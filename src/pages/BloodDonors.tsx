import { useEffect, useMemo, useState } from 'react';
import { Droplet, Loader2, MapPin, Phone, Search, ShieldCheck, ShieldAlert } from 'lucide-react';
import { supabase, type Profile } from '../lib/supabase';
import { getCurrentLocation, haversineKm } from '../utils/geo';
import { useAuth } from '../context/AuthContext';

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

/** Compatibility: who can donate to a recipient of the given group. */
const CAN_DONATE_TO: Record<string, string[]> = {
  'O-': ['O-', 'O+', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'],
  'O+': ['O+', 'A+', 'B+', 'AB+'],
  'A-': ['A+', 'A-', 'AB+', 'AB-'],
  'A+': ['A+', 'AB+'],
  'B-': ['B+', 'B-', 'AB+', 'AB-'],
  'B+': ['B+', 'AB+'],
  'AB-': ['AB+', 'AB-'],
  'AB+': ['AB+'],
};

export type DonorMatch = {
  profile: Profile;
  distanceKm: number | null;
  compatibility: 'exact' | 'compatible' | 'any';
};

export function matchDonors(
  donors: Profile[],
  group: string,
  userPos: { lat: number; lng: number } | null
): DonorMatch[] {
  const compatible = CAN_DONATE_TO[group] ?? [group];
  return donors
    .filter((d) => d.is_donor && d.is_available && d.user_id)
    .map((d) => ({
      profile: d,
      distanceKm:
        userPos && d.latitude != null && d.longitude != null
          ? haversineKm(userPos.lat, userPos.lng, d.latitude, d.longitude)
          : null,
      compatibility: (d.blood_group === group
        ? 'exact'
        : compatible.includes(d.blood_group)
        ? 'compatible'
        : 'any') as DonorMatch['compatibility'],
    }))
    .filter((m) => m.compatibility !== 'any')
    .map((m) => ({ ...m, compatibility: m.compatibility as 'exact' | 'compatible' }))
    .sort((a, b) => {
      const rank: Record<'exact' | 'compatible', number> = { exact: 0, compatible: 1 };
      if (rank[a.compatibility] !== rank[b.compatibility]) {
        return rank[a.compatibility] - rank[b.compatibility];
      }
      return (a.distanceKm ?? 1e9) - (b.distanceKm ?? 1e9);
    });
}

export default function BloodDonors() {
  const { profile } = useAuth();
  const [donors, setDonors] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [locating, setLocating] = useState(false);
  const [userPos, setUserPos] = useState<{ lat: number; lng: number } | null>(null);
  const [group, setGroup] = useState(profile?.blood_group || 'O+');
  const [radius, setRadius] = useState<number>(25);
  const [note, setNote] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  useEffect(() => {
    (async () => {
      const { data } = await supabase.from('profiles').select('*').eq('is_donor', true).eq('is_available', true);
      setDonors(data ?? []);
      setLoading(false);
    })();
  }, []);

  useEffect(() => {
    if (profile?.latitude != null && profile?.longitude != null) {
      setUserPos({ lat: profile.latitude, lng: profile.longitude });
    }
  }, [profile?.latitude, profile?.longitude]);

  async function useMyLocation() {
    setLocating(true);
    setNote(null);
    try {
      const pos = await getCurrentLocation();
      setUserPos(pos);
      await supabase
        .from('profiles')
        .update({ latitude: pos.lat, longitude: pos.lng })
        .eq('user_id', profile?.user_id ?? '');
    } catch (err) {
      setNote(err instanceof Error ? err.message : 'Could not get your location.');
    } finally {
      setLocating(false);
    }
  }

  const matches = useMemo(() => matchDonors(donors, group, userPos), [donors, group, userPos]);
  const visible = useMemo(
    () =>
      matches
        .filter((m) => userPos == null || m.distanceKm == null || m.distanceKm <= radius)
        .filter((m) => {
          if (!search.trim()) return true;
          const q = search.toLowerCase();
          return (
            m.profile.full_name.toLowerCase().includes(q) ||
            m.profile.city.toLowerCase().includes(q)
          );
        }),
    [matches, userPos, radius, search]
  );

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-teal-700" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
          <Droplet className="h-6 w-6 text-red-600" />
          Blood Donor Search
        </h1>
        <p className="text-slate-500 text-sm mt-1">
          Smart matching: exact blood group first, then compatible groups, nearest first.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          onClick={useMyLocation}
          disabled={locating}
          className="inline-flex items-center gap-2 text-sm font-medium text-teal-700 bg-teal-50 hover:bg-teal-100 px-4 py-2 rounded-lg transition-colors disabled:opacity-60"
        >
          {locating ? <Loader2 className="h-4 w-4 animate-spin" /> : <MapPin className="h-4 w-4" />}
          {userPos ? 'Refresh location' : 'Use my current location'}
        </button>
        <div className="flex items-center gap-1.5">
          {BLOOD_GROUPS.map((g) => (
            <button
              key={g}
              onClick={() => setGroup(g)}
              className={`px-2.5 py-1 rounded-full text-xs font-semibold transition-colors ${
                group === g ? 'bg-red-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {g}
            </button>
          ))}
        </div>
        {userPos && (
          <div className="flex items-center gap-2 text-sm text-slate-600">
            <span>Radius:</span>
            {[5, 10, 25, 50].map((r) => (
              <button
                key={r}
                onClick={() => setRadius(r)}
                className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                  radius === r ? 'bg-teal-700 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {r} km
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter by donor name or city..."
          className="w-full pl-9 pr-4 py-2.5 rounded-xl border border-slate-300 bg-white shadow-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
        />
      </div>

      {note && (
        <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">{note}</p>
      )}

      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
        {visible.map(({ profile: d, distanceKm, compatibility }) => (
          <div key={d.id} className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm hover:shadow-md transition-shadow">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-semibold text-slate-800">{d.full_name || 'Anonymous donor'}</h3>
                <p className="text-xs text-slate-500">{d.city || 'City not set'}</p>
              </div>
              <span className="bg-red-600 text-white text-sm font-bold px-2.5 py-1 rounded-full">
                {d.blood_group || '?'}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 mt-3">
              {compatibility === 'exact' ? (
                <span className="text-xs font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                  Exact group match
                </span>
              ) : (
                <span className="text-xs font-medium text-teal-700 bg-teal-50 px-2 py-0.5 rounded-full">
                  Compatible ({d.blood_group} can donate to {group})
                </span>
              )}
              {distanceKm != null && (
                <span className="text-xs text-slate-500">{distanceKm.toFixed(1)} km away</span>
              )}
              {d.last_donation_date && (
                <span className="text-xs text-slate-400">
                  Last: {new Date(d.last_donation_date).toLocaleDateString()}
                </span>
              )}
            </div>
            {d.phone && (
              <a
                href={`tel:${d.phone}`}
                className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 px-3 py-1.5 rounded-lg transition-colors"
              >
                <Phone className="h-3.5 w-3.5" /> Call donor
              </a>
            )}
          </div>
        ))}
      </div>

      {visible.length === 0 && (
        <div className="bg-white rounded-xl border border-slate-200 p-6 text-sm text-slate-500">
          No available donors matched. Try a wider radius, a compatible blood group, or clear filters.
        </div>
      )}

      <p className="text-xs text-slate-400 flex items-center gap-1.5">
        {matches.length > 0 ? <ShieldCheck className="h-4 w-4" /> : <ShieldAlert className="h-4 w-4" />}
        Potential matches are not confirmations — a donor must respond to your request before you can rely on them.
      </p>
    </div>
  );
}
