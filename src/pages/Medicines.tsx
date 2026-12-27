import { useEffect, useMemo, useState } from 'react';
import { Search, Pill, MapPin, Package, Loader2, AlertTriangle, Repeat, Phone, Navigation } from 'lucide-react';
import { supabase, type Medicine, type Pharmacy, type PharmacyStock } from '../lib/supabase';
import { matchMedicines, findCompositionAlternatives, resolveBestMatch, type MatchResult } from '../utils/medicineMatching';
import { getCurrentLocation, haversineKm, mapsLink } from '../utils/geo';
import { useAuth } from '../context/AuthContext';

type PharmacyAvailability = {
  pharmacy: Pharmacy;
  quantity: number | null;
  distanceKm: number | null;
  updatedAt: string | null;
};

const matchTypeLabel: Record<MatchResult['matchType'], string> = {
  exact: 'Exact match',
  alias: 'Brand name match',
  partial: 'Similar name',
  composition: 'Same composition',
};

export default function Medicines() {
  const { profile } = useAuth();
  const [catalogue, setCatalogue] = useState<Medicine[]>([]);
  const [pharmacies, setPharmacies] = useState<Pharmacy[]>([]);
  const [stock, setStock] = useState<PharmacyStock[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [locating, setLocating] = useState(false);
  const [userPos, setUserPos] = useState<{ lat: number; lng: number } | null>(null);
  const [locationNote, setLocationNote] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const [med, ph, st] = await Promise.all([
        supabase.from('medicines').select('*').order('name'),
        supabase.from('pharmacies').select('*').eq('is_active', true),
        supabase.from('pharmacy_stock').select('*'),
      ]);
      setCatalogue(med.data ?? []);
      setPharmacies(ph.data ?? []);
      setStock(st.data ?? []);
      setLoading(false);
    })();
  }, []);

  // Auto-use saved profile location when available.
  useEffect(() => {
    if (profile?.latitude != null && profile?.longitude != null) {
      setUserPos({ lat: profile.latitude, lng: profile.longitude });
    }
  }, [profile?.latitude, profile?.longitude]);

  const results = useMemo(() => matchMedicines(query, catalogue), [query, catalogue]);
  const best = useMemo(() => (query.trim() ? resolveBestMatch(query, catalogue) : null), [query, catalogue]);
  const alternatives = useMemo(
    () => (best ? findCompositionAlternatives(best.medicine, catalogue) : []),
    [best, catalogue]
  );

  const availability = useMemo<PharmacyAvailability[]>(() => {
    if (!best) return [];
    const relevantStock = stock.filter((s) => s.medicine_id === best.medicine.id);
    return pharmacies
      .map((pharmacy) => {
        const s = relevantStock.find((x) => x.pharmacy_id === pharmacy.id) ?? null;
        return {
          pharmacy,
          quantity: s ? s.quantity : null,
          distanceKm:
            userPos ? haversineKm(userPos.lat, userPos.lng, pharmacy.latitude, pharmacy.longitude) : null,
          updatedAt: s?.updated_at ?? null,
        };
      })
      .sort((a, b) => (a.distanceKm ?? 1e9) - (b.distanceKm ?? 1e9));
  }, [best, pharmacies, stock, userPos]);

  async function useMyLocation() {
    setLocating(true);
    setLocationNote(null);
    try {
      const pos = await getCurrentLocation();
      setUserPos(pos);
      await supabase
        .from('profiles')
        .update({ latitude: pos.lat, longitude: pos.lng })
        .eq('user_id', profile?.user_id ?? '');
    } catch (err) {
      setLocationNote(err instanceof Error ? err.message : 'Could not get your location.');
    } finally {
      setLocating(false);
    }
  }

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
          <Pill className="h-6 w-6 text-teal-700" />
          Medicine Search
        </h1>
        <p className="text-slate-500 text-sm mt-1">
          Search by brand name, alternate brand name, or active composition.
        </p>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="e.g. Dolo, Paracetamol, Crocin 500..."
          className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-300 bg-white shadow-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
        />
      </div>

      <button
        onClick={useMyLocation}
        disabled={locating}
        className="inline-flex items-center gap-2 text-sm font-medium text-teal-700 bg-teal-50 hover:bg-teal-100 px-4 py-2 rounded-lg transition-colors disabled:opacity-60"
      >
        {locating ? <Loader2 className="h-4 w-4 animate-spin" /> : <MapPin className="h-4 w-4" />}
        {userPos ? 'Location set — refresh' : 'Use my current location'}
      </button>
      {locationNote && (
        <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          {locationNote}
        </p>
      )}

      {query.trim() === '' && (
        <div className="bg-white rounded-xl border border-slate-200 p-6 text-slate-500 text-sm">
          Start typing to search the {catalogue.length}-medicine catalogue. Results show exact
          matches, brand aliases, similar names and same-composition options.
        </div>
      )}

      {results.length > 0 && (
        <div className="space-y-3">
          {results.slice(0, 8).map((r) => (
            <div key={r.medicine.id} className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="font-semibold text-slate-800 text-lg">{r.medicine.name}</h3>
                  <p className="text-sm text-slate-500">
                    {r.medicine.composition} {r.medicine.strength && `· ${r.medicine.strength}`}{' '}
                    {r.medicine.form && `· ${r.medicine.form}`}
                  </p>
                </div>
                <span className={`text-xs font-medium px-2.5 py-1 rounded-full ${
                  r.matchType === 'exact' ? 'bg-emerald-100 text-emerald-700'
                  : r.matchType === 'alias' ? 'bg-teal-100 text-teal-700'
                  : 'bg-slate-100 text-slate-600'
                }`}>
                  {matchTypeLabel[r.matchType]}
                </span>
              </div>
              {r.matchType === 'alias' && (
                <p className="text-xs text-teal-700 mt-2">{r.matchedOn}</p>
              )}
              <div className="flex items-center gap-4 mt-3 text-sm text-slate-600">
                <span className="font-medium">₹{Number(r.medicine.price).toFixed(2)}</span>
                {r.medicine.prescription_required && (
                  <span className="text-amber-700 flex items-center gap-1">
                    <AlertTriangle className="h-3.5 w-3.5" /> Prescription required
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {query.trim() !== '' && results.length === 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-6">
          <p className="font-medium text-amber-800 flex items-center gap-2">
            <AlertTriangle className="h-5 w-5" /> No match in the catalogue
          </p>
          <p className="text-sm text-amber-700 mt-2">
            This medicine was not found. Check the spelling, ask a pharmacist, or try the active
            ingredient name printed on the pack. Do not substitute medicines on your own.
          </p>
        </div>
      )}

      {best && (
        <section className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-5 border-b border-slate-100 flex items-center gap-2">
            <Package className="h-5 w-5 text-teal-700" />
            <h2 className="font-semibold text-slate-800">
              Availability — {best.medicine.name}
              {userPos && <span className="text-sm font-normal text-slate-500"> (nearest first)</span>}
            </h2>
          </div>
          {availability.length === 0 ? (
            <p className="p-5 text-sm text-slate-500">No partner pharmacies carry stock yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {availability.map(({ pharmacy, quantity, distanceKm, updatedAt }) => {
                const inStock = quantity != null && quantity > 0;
                return (
                  <li key={pharmacy.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-medium text-slate-800">{pharmacy.name}</p>
                      <p className="text-xs text-slate-500">
                        {pharmacy.address}{pharmacy.address && ' · '}
                        {distanceKm != null ? `${distanceKm.toFixed(1)} km away · ` : ''}
                        Open {pharmacy.opens_at}–{pharmacy.closes_at}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      {quantity == null ? (
                        <span className="text-xs text-slate-400">No stock data</span>
                      ) : (
                        <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
                          inStock ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'
                        }`}>
                          {inStock ? `${quantity} in stock` : 'Out of stock'}
                        </span>
                      )}
                      {updatedAt && (
                        <span className="text-[10px] text-slate-400">
                          upd. {new Date(updatedAt).toLocaleTimeString()}
                        </span>
                      )}
                      {pharmacy.phone && (
                        <a href={`tel:${pharmacy.phone}`} className="p-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600" title="Call pharmacy">
                          <Phone className="h-4 w-4" />
                        </a>
                      )}
                      <a
                        href={mapsLink(pharmacy.latitude, pharmacy.longitude, pharmacy.name)}
                        target="_blank"
                        rel="noreferrer"
                        className="p-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600"
                        title="Directions"
                      >
                        <Navigation className="h-4 w-4" />
                      </a>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {best && alternatives.length > 0 && (
        <section className="bg-teal-50 border border-teal-200 rounded-xl p-5">
          <h2 className="font-semibold text-teal-800 flex items-center gap-2">
            <Repeat className="h-5 w-5" />
            Same-composition alternatives for {best.medicine.name}
          </h2>
          <p className="text-xs text-teal-700 mt-1 mb-3">
            These contain the same active composition ({best.medicine.composition}). Verify strength
            and dosage form with a registered pharmacist or doctor before substituting.
          </p>
          <ul className="space-y-2">
            {alternatives.map((alt) => (
              <li key={alt.id} className="bg-white rounded-lg border border-teal-100 p-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-medium text-slate-800">{alt.name}</p>
                  <p className="text-xs text-slate-500">{alt.composition} {alt.strength && `· ${alt.strength}`}</p>
                </div>
                <span className="text-sm font-medium text-slate-600">₹{Number(alt.price).toFixed(2)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
