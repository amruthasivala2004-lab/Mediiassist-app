import { useEffect, useMemo, useState } from 'react';
import { MapPin, Loader2, Phone, Navigation, Package, Clock, Search } from 'lucide-react';
import { supabase, type Pharmacy, type PharmacyStock, type Medicine } from '../lib/supabase';
import { getCurrentLocation, haversineKm, mapsLink } from '../utils/geo';
import { useAuth } from '../context/AuthContext';

type PharmacyWithStock = Pharmacy & {
  distanceKm: number | null;
  stockCount: number;
  lowStock: number;
  outOfStock: number;
};

export default function Pharmacies() {
  const { profile } = useAuth();
  const [pharmacies, setPharmacies] = useState<Pharmacy[]>([]);
  const [stock, setStock] = useState<PharmacyStock[]>([]);
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [loading, setLoading] = useState(true);
  const [locating, setLocating] = useState(false);
  const [userPos, setUserPos] = useState<{ lat: number; lng: number } | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [radius, setRadius] = useState<number>(25);
  const [search, setSearch] = useState('');

  useEffect(() => {
    (async () => {
      const [ph, st, med] = await Promise.all([
        supabase.from('pharmacies').select('*').eq('is_active', true).order('name'),
        supabase.from('pharmacy_stock').select('*'),
        supabase.from('medicines').select('id, name, aliases, composition, strength, form, manufacturer, price, prescription_required, description'),
      ]);
      setPharmacies(ph.data ?? []);
      setStock(st.data ?? []);
      setMedicines(med.data ?? []);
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

  const list = useMemo<PharmacyWithStock[]>(() => {
    const medName = new Map(medicines.map((m) => [m.id, m.name]));
    let out: PharmacyWithStock[] = pharmacies.map((p) => {
      const pStock = stock.filter((s) => s.pharmacy_id === p.id);
      return {
        ...p,
        distanceKm: userPos ? haversineKm(userPos.lat, userPos.lng, p.latitude, p.longitude) : null,
        stockCount: pStock.filter((s) => s.quantity > 0).length,
        lowStock: pStock.filter((s) => s.quantity > 0 && s.quantity <= 5).length,
        outOfStock: pStock.filter((s) => s.quantity === 0).length,
      };
    });
    if (search.trim()) {
      const q = search.toLowerCase();
      const matchingMedIds = new Set(
        medicines.filter((m) => m.name.toLowerCase().includes(q)).map((m) => m.id)
      );
      out = out.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.address.toLowerCase().includes(q) ||
          stock.some((s) => s.pharmacy_id === p.id && s.quantity > 0 && matchingMedIds.has(s.medicine_id))
      );
    }
    if (userPos) {
      out = out.filter((p) => (p.distanceKm ?? 0) <= radius);
      out.sort((a, b) => (a.distanceKm ?? 0) - (b.distanceKm ?? 0));
    }
    return out;
  }, [pharmacies, stock, medicines, userPos, radius, search]);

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
          <MapPin className="h-6 w-6 text-teal-700" />
          Nearby Pharmacies
        </h1>
        <p className="text-slate-500 text-sm mt-1">
          Pharmacies near your location with their live stock summary.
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
          placeholder="Filter by pharmacy name, area, or medicine in stock..."
          className="w-full pl-9 pr-4 py-2.5 rounded-xl border border-slate-300 bg-white shadow-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
        />
      </div>

      {note && (
        <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">{note}</p>
      )}

      {!userPos && (
        <p className="text-sm text-slate-500">
          Set your location to sort pharmacies by distance and filter by radius. Stock counts are
          live partner data; always call ahead to confirm before travelling.
        </p>
      )}

      <div className="grid md:grid-cols-2 gap-4">
        {list.map((p) => (
          <div key={p.id} className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm hover:shadow-md transition-shadow">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-semibold text-slate-800">{p.name}</h3>
                <p className="text-xs text-slate-500">{p.address}</p>
              </div>
              {p.distanceKm != null && (
                <span className="text-xs font-semibold text-teal-700 bg-teal-50 px-2.5 py-1 rounded-full whitespace-nowrap">
                  {p.distanceKm.toFixed(1)} km
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-3 mt-3 text-xs text-slate-500">
              <span className="flex items-center gap-1"><Clock className="h-3.5 w-3.5" /> {p.opens_at}–{p.closes_at}</span>
              <span className="flex items-center gap-1"><Package className="h-3.5 w-3.5" /> {p.stockCount} medicines in stock</span>
              {p.lowStock > 0 && <span className="text-amber-600">{p.lowStock} low</span>}
              {p.outOfStock > 0 && <span className="text-red-600">{p.outOfStock} out</span>}
            </div>
            <div className="flex items-center gap-2 mt-4">
              {p.phone && (
                <a href={`tel:${p.phone}`} className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 bg-teal-50 hover:bg-teal-100 px-3 py-1.5 rounded-lg transition-colors">
                  <Phone className="h-3.5 w-3.5" /> Call
                </a>
              )}
              <a
                href={mapsLink(p.latitude, p.longitude, p.name)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-lg transition-colors"
              >
                <Navigation className="h-3.5 w-3.5" /> Directions
              </a>
            </div>
          </div>
        ))}
      </div>

      {list.length === 0 && (
        <div className="bg-white rounded-xl border border-slate-200 p-6 text-sm text-slate-500">
          No pharmacies match. Try a wider radius or clear the filter.
        </div>
      )}
    </div>
  );
}
