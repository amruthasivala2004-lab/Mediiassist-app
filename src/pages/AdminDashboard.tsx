import { useCallback, useEffect, useMemo, useState } from 'react';
import { Shield, Loader2, Pill, MapPin, Package, Droplet, Plus, Minus, RefreshCw, Users } from 'lucide-react';
import { supabase, type Medicine, type Pharmacy, type PharmacyStock, type BloodRequest, type Profile } from '../lib/supabase';

type Tab = 'overview' | 'stock' | 'pharmacies' | 'requests' | 'users';

export default function AdminDashboard() {
  const [tab, setTab] = useState<Tab>('overview');
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [pharmacies, setPharmacies] = useState<Pharmacy[]>([]);
  const [stock, setStock] = useState<PharmacyStock[]>([]);
  const [requests, setRequests] = useState<BloodRequest[]>([]);
  const [users, setUsers] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [newPharmacy, setNewPharmacy] = useState({ name: '', address: '', city: '', phone: '', latitude: '', longitude: '' });
  const [pharmacyError, setPharmacyError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [med, ph, st, req, usr] = await Promise.all([
      supabase.from('medicines').select('*').order('name'),
      supabase.from('pharmacies').select('*').order('name'),
      supabase.from('pharmacy_stock').select('*'),
      supabase.from('blood_requests').select('*').order('created_at', { ascending: false }).limit(50),
      supabase.from('profiles').select('*').order('created_at', { ascending: false }),
    ]);
    setMedicines(med.data ?? []);
    setPharmacies(ph.data ?? []);
    setStock(st.data ?? []);
    setRequests(req.data ?? []);
    setUsers(usr.data ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function adjustStock(pharmacyId: string, medicineId: string, delta: number) {
    setBusy(pharmacyId + medicineId);
    const existing = stock.find((s) => s.pharmacy_id === pharmacyId && s.medicine_id === medicineId);
    if (existing) {
      await supabase
        .from('pharmacy_stock')
        .update({ quantity: Math.max(0, existing.quantity + delta), updated_at: new Date().toISOString() })
        .eq('id', existing.id);
    } else if (delta > 0) {
      await supabase.from('pharmacy_stock').insert({ pharmacy_id: pharmacyId, medicine_id: medicineId, quantity: delta });
    }
    await load();
    setBusy(null);
  }

  async function addPharmacy() {
    setPharmacyError(null);
    const lat = Number(newPharmacy.latitude);
    const lng = Number(newPharmacy.longitude);
    if (!newPharmacy.name.trim() || !Number.isFinite(lat) || !Number.isFinite(lng)) {
      setPharmacyError('Name, latitude and longitude are required (numbers for coordinates).');
      return;
    }
    const { error } = await supabase.from('pharmacies').insert({
      name: newPharmacy.name,
      address: newPharmacy.address,
      city: newPharmacy.city,
      phone: newPharmacy.phone,
      latitude: lat,
      longitude: lng,
    });
    if (error) {
      setPharmacyError(error.message);
      return;
    }
    setNewPharmacy({ name: '', address: '', city: '', phone: '', latitude: '', longitude: '' });
    load();
  }

  async function setRequestStatus(id: string, status: BloodRequest['status']) {
    setBusy(id);
    await supabase.from('blood_requests').update({ status }).eq('id', id);
    await load();
    setBusy(null);
  }

  const stats = useMemo(
    () => ({
      medicines: medicines.length,
      pharmacies: pharmacies.length,
      stockRows: stock.length,
      outOfStock: stock.filter((s) => s.quantity === 0).length,
      lowStock: stock.filter((s) => s.quantity > 0 && s.quantity <= 5).length,
      openRequests: requests.filter((r) => r.status === 'open').length,
      donors: users.filter((u) => u.is_donor).length,
      availableDonors: users.filter((u) => u.is_donor && u.is_available).length,
    }),
    [medicines, pharmacies, stock, requests, users]
  );

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-teal-700" />
      </div>
    );
  }

  const tabs: { id: Tab; label: string }[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'stock', label: 'Live Stock' },
    { id: 'pharmacies', label: 'Pharmacies' },
    { id: 'requests', label: 'Blood Requests' },
    { id: 'users', label: 'Users & Donors' },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
          <Shield className="h-6 w-6 text-slate-700" />
          Admin Dashboard
        </h1>
        <p className="text-slate-500 text-sm mt-1">
          Manage the medicine catalogue, partner pharmacies, live stock and blood requests.
        </p>
      </div>

      <div className="flex gap-1 flex-wrap border-b border-slate-200">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-4 py-2 text-sm font-medium transition-colors border-b-2 -mb-px ${
              tab === t.id ? 'border-teal-700 text-teal-700' : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            { icon: Pill, label: 'Medicines', value: stats.medicines },
            { icon: MapPin, label: 'Pharmacies', value: stats.pharmacies },
            { icon: Package, label: 'Stock entries', value: stats.stockRows },
            { icon: Package, label: 'Low stock', value: stats.lowStock },
            { icon: Package, label: 'Out of stock', value: stats.outOfStock },
            { icon: Droplet, label: 'Open blood requests', value: stats.openRequests },
            { icon: Users, label: 'Registered donors', value: stats.donors },
            { icon: Users, label: 'Available donors', value: stats.availableDonors },
          ].map(({ icon: Icon, label, value }) => (
            <div key={label} className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
              <Icon className="h-5 w-5 text-teal-700 mb-2" />
              <p className="text-2xl font-bold text-slate-800">{value}</p>
              <p className="text-xs text-slate-500">{label}</p>
            </div>
          ))}
        </div>
      )}

      {tab === 'stock' && (
        <div className="space-y-4">
          <p className="text-sm text-slate-500 flex items-center gap-2">
            <RefreshCw className="h-4 w-4" />
            Adjust live stock per pharmacy and medicine. Changes reflect instantly for users.
          </p>
          {pharmacies.map((p) => (
            <div key={p.id} className="bg-white rounded-xl border border-slate-200 shadow-sm p-5">
              <h3 className="font-semibold text-slate-800 mb-3">{p.name} <span className="text-xs font-normal text-slate-400">{p.city}</span></h3>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {medicines.slice(0, 12).map((m) => {
                  const s = stock.find((x) => x.pharmacy_id === p.id && x.medicine_id === m.id);
                  const qty = s?.quantity ?? 0;
                  return (
                    <div key={m.id} className="flex items-center justify-between gap-2 bg-slate-50 rounded-lg px-3 py-2">
                      <span className="text-sm text-slate-700 truncate">{m.name}</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => adjustStock(p.id, m.id, -1)}
                          disabled={busy === p.id + m.id || qty === 0}
                          className="p-1 rounded bg-white border border-slate-200 hover:bg-slate-100 disabled:opacity-40"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className={`text-sm font-semibold w-8 text-center ${qty === 0 ? 'text-red-600' : qty <= 5 ? 'text-amber-600' : 'text-emerald-700'}`}>
                          {qty}
                        </span>
                        <button
                          onClick={() => adjustStock(p.id, m.id, 1)}
                          disabled={busy === p.id + m.id}
                          className="p-1 rounded bg-white border border-slate-200 hover:bg-slate-100"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'pharmacies' && (
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5">
            <h3 className="font-semibold text-slate-800 mb-3">Add partner pharmacy</h3>
            <div className="grid md:grid-cols-3 gap-3">
              <input value={newPharmacy.name} onChange={(e) => setNewPharmacy({ ...newPharmacy, name: e.target.value })} placeholder="Pharmacy name *" className="border border-slate-300 rounded-lg px-3 py-2" />
              <input value={newPharmacy.address} onChange={(e) => setNewPharmacy({ ...newPharmacy, address: e.target.value })} placeholder="Address" className="border border-slate-300 rounded-lg px-3 py-2" />
              <input value={newPharmacy.city} onChange={(e) => setNewPharmacy({ ...newPharmacy, city: e.target.value })} placeholder="City" className="border border-slate-300 rounded-lg px-3 py-2" />
              <input value={newPharmacy.phone} onChange={(e) => setNewPharmacy({ ...newPharmacy, phone: e.target.value })} placeholder="Phone" className="border border-slate-300 rounded-lg px-3 py-2" />
              <input value={newPharmacy.latitude} onChange={(e) => setNewPharmacy({ ...newPharmacy, latitude: e.target.value })} placeholder="Latitude * e.g. 12.9716" className="border border-slate-300 rounded-lg px-3 py-2" />
              <input value={newPharmacy.longitude} onChange={(e) => setNewPharmacy({ ...newPharmacy, longitude: e.target.value })} placeholder="Longitude * e.g. 77.5946" className="border border-slate-300 rounded-lg px-3 py-2" />
            </div>
            {pharmacyError && <p className="mt-2 text-sm text-red-600">{pharmacyError}</p>}
            <button onClick={addPharmacy} className="mt-3 inline-flex items-center gap-2 bg-teal-700 hover:bg-teal-800 text-white font-medium px-4 py-2 rounded-lg transition-colors">
              <Plus className="h-4 w-4" /> Add pharmacy
            </button>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Name</th><th className="px-4 py-3">City</th><th className="px-4 py-3">Phone</th><th className="px-4 py-3">Location</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pharmacies.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3 font-medium text-slate-800">{p.name}</td>
                    <td className="px-4 py-3 text-slate-600">{p.city}</td>
                    <td className="px-4 py-3 text-slate-600">{p.phone || '—'}</td>
                    <td className="px-4 py-3 text-slate-500 text-xs">{p.latitude.toFixed(4)}, {p.longitude.toFixed(4)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'requests' && (
        <div className="space-y-3">
          {requests.length === 0 && <p className="text-sm text-slate-500">No blood requests yet.</p>}
          {requests.map((r) => (
            <div key={r.id} className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-medium text-slate-800">
                  <span className="bg-red-600 text-white text-xs font-bold px-2 py-0.5 rounded-full mr-2">{r.blood_group}</span>
                  {r.patient_name || 'Patient'} · {r.units_needed} unit(s) · {r.urgency}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  {r.hospital && `${r.hospital} · `}{r.city && `${r.city} · `}{new Date(r.created_at).toLocaleString()}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-600">{r.status}</span>
                {r.status === 'open' && (
                  <>
                    <button onClick={() => setRequestStatus(r.id, 'fulfilled')} disabled={busy === r.id} className="text-xs font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-3 py-1.5 rounded-lg">Fulfilled</button>
                    <button onClick={() => setRequestStatus(r.id, 'cancelled')} disabled={busy === r.id} className="text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-lg">Cancel</button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'users' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Name</th><th className="px-4 py-3">City</th><th className="px-4 py-3">Blood group</th><th className="px-4 py-3">Donor</th><th className="px-4 py-3">Available</th><th className="px-4 py-3">Admin</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="px-4 py-3 font-medium text-slate-800">{u.full_name || '—'}</td>
                  <td className="px-4 py-3 text-slate-600">{u.city || '—'}</td>
                  <td className="px-4 py-3 text-slate-600">{u.blood_group || '—'}</td>
                  <td className="px-4 py-3">{u.is_donor ? 'Yes' : '—'}</td>
                  <td className="px-4 py-3">{u.is_donor ? (u.is_available ? 'Yes' : 'No') : '—'}</td>
                  <td className="px-4 py-3">{u.is_admin ? 'Yes' : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
