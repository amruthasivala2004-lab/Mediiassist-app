import { useCallback, useEffect, useMemo, useState } from 'react';
import { HeartPulse, Loader2, MapPin, Phone, MessageSquare, CheckCircle2, XCircle, Clock } from 'lucide-react';
import { supabase, type BloodRequest, type DonorResponse, type Profile, type AppNotification } from '../lib/supabase';
import { getCurrentLocation, haversineKm } from '../utils/geo';
import { useAuth } from '../context/AuthContext';
import { matchDonors } from './BloodDonors';

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

export default function BloodRequests() {
  const { profile } = useAuth();
  const [requests, setRequests] = useState<BloodRequest[]>([]);
  const [responses, setResponses] = useState<DonorResponse[]>([]);
  const [donors, setDonors] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    patient_name: '',
    blood_group: 'O+',
    units_needed: 1,
    hospital: '',
    city: '',
    urgency: 'urgent' as 'low' | 'urgent' | 'critical',
    notes: '',
  });

  const load = useCallback(async () => {
    const [req, res, d] = await Promise.all([
      supabase.from('blood_requests').select('*').order('created_at', { ascending: false }),
      supabase.from('donor_responses').select('*').order('created_at', { ascending: false }),
      supabase.from('profiles').select('*'),
    ]);
    setRequests(req.data ?? []);
    setResponses(res.data ?? []);
    setDonors(d.data ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Realtime: refresh when requests or responses change.
  useEffect(() => {
    const channel = supabase
      .channel('blood-requests-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'blood_requests' }, load)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'donor_responses' }, load)
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [load]);

  async function createRequest() {
    setError(null);
    setCreating(true);
    let lat: number | null = profile?.latitude ?? null;
    let lng: number | null = profile?.longitude ?? null;
    if (lat == null || lng == null) {
      try {
        const pos = await getCurrentLocation();
        lat = pos.lat;
        lng = pos.lng;
        await supabase
          .from('profiles')
          .update({ latitude: lat, longitude: lng })
          .eq('user_id', profile?.user_id ?? '');
      } catch {
        // location optional; request still creatable
      }
    }

    const { data, error: insertError } = await supabase
      .from('blood_requests')
      .insert({
        patient_name: form.patient_name,
        blood_group: form.blood_group,
        units_needed: form.units_needed,
        hospital: form.hospital,
        city: form.city,
        urgency: form.urgency,
        notes: form.notes,
        latitude: lat,
        longitude: lng,
      })
      .select()
      .maybeSingle();

    if (insertError || !data) {
      setError(insertError?.message ?? 'Could not create the request.');
      setCreating(false);
      return;
    }

    // Smart donor matching + notification of every matched available donor.
    const matches = matchDonors(donors, form.blood_group, lat != null && lng != null ? { lat, lng } : null);
    if (matches.length > 0) {
      const rows = matches.slice(0, 50).map((m) => ({
        user_id: m.profile.user_id,
        type: 'blood_request',
        title: `Urgent: ${form.blood_group} blood needed`,
        body: `${form.patient_name || 'A patient'} needs ${form.units_needed} unit(s) of ${form.blood_group} at ${form.hospital || form.city || 'nearby hospital'}. You are ${m.distanceKm != null ? `${m.distanceKm.toFixed(1)} km` : 'nearby'} away and a ${m.compatibility} match.`,
        request_id: data.id,
      }));
      await supabase.from('notifications').insert(rows);
    }

    setForm({ patient_name: '', blood_group: 'O+', units_needed: 1, hospital: '', city: '', urgency: 'urgent', notes: '' });
    setCreating(false);
    load();
  }

  async function respondTo(requestId: string, status: 'interested' | 'declined' | 'confirmed') {
    if (!profile) return;
    setBusy(requestId + status);
    const existing = responses.find((r) => r.request_id === requestId && r.donor_user_id === profile.user_id);
    if (existing) {
      await supabase.from('donor_responses').update({ status }).eq('id', existing.id);
    } else {
      await supabase.from('donor_responses').insert({ request_id: requestId, status });
    }

    const req = requests.find((r) => r.id === requestId);
    if (req) {
      await supabase.from('notifications').insert({
        user_id: req.user_id,
        type: 'donor_response',
        title: status === 'declined' ? 'Donor cannot help' : 'Donor responded to your request',
        body: `${profile.full_name || 'A donor'} (${profile.blood_group || 'group unknown'}) responded: ${status}.`,
        request_id: requestId,
      });
    }
    setBusy(null);
    load();
  }

  async function closeRequest(id: string, status: 'fulfilled' | 'cancelled') {
    setBusy(id + status);
    await supabase.from('blood_requests').update({ status }).eq('id', id);
    setBusy(null);
    load();
  }

  const profilesById = useMemo(() => {
    const map = new Map<string, Profile>();
    donors.forEach((d) => map.set(d.user_id, d));
    return map;
  }, [donors]);

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-teal-700" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
          <HeartPulse className="h-6 w-6 text-rose-600" />
          Emergency Blood Requests
        </h1>
        <p className="text-slate-500 text-sm mt-1">
          Creating a request automatically notifies every available matching donor near you.
        </p>
      </div>

      <section className="bg-white rounded-xl border border-slate-200 shadow-sm p-6">
        <h2 className="font-semibold text-slate-800 mb-4">New emergency request</h2>
        <div className="grid md:grid-cols-2 gap-4">
          <input
            value={form.patient_name}
            onChange={(e) => setForm({ ...form, patient_name: e.target.value })}
            placeholder="Patient name"
            className="border border-slate-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500"
          />
          <select
            value={form.blood_group}
            onChange={(e) => setForm({ ...form, blood_group: e.target.value })}
            className="border border-slate-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500"
          >
            {BLOOD_GROUPS.map((g) => <option key={g}>{g}</option>)}
          </select>
          <input
            type="number"
            min={1}
            max={10}
            value={form.units_needed}
            onChange={(e) => setForm({ ...form, units_needed: Number(e.target.value) })}
            placeholder="Units needed"
            className="border border-slate-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500"
          />
          <select
            value={form.urgency}
            onChange={(e) => setForm({ ...form, urgency: e.target.value as typeof form.urgency })}
            className="border border-slate-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500"
          >
            <option value="low">Low urgency</option>
            <option value="urgent">Urgent</option>
            <option value="critical">Critical</option>
          </select>
          <input
            value={form.hospital}
            onChange={(e) => setForm({ ...form, hospital: e.target.value })}
            placeholder="Hospital name"
            className="border border-slate-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500"
          />
          <input
            value={form.city}
            onChange={(e) => setForm({ ...form, city: e.target.value })}
            placeholder="City / area"
            className="border border-slate-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500"
          />
          <textarea
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
            placeholder="Additional notes (ward, contact person, time...)"
            rows={2}
            className="md:col-span-2 border border-slate-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500"
          />
        </div>
        {error && (
          <p className="mt-3 text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>
        )}
        <button
          onClick={createRequest}
          disabled={creating}
          className="mt-4 inline-flex items-center gap-2 bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white font-medium px-5 py-2.5 rounded-lg transition-colors"
        >
          {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <HeartPulse className="h-4 w-4" />}
          Create request &amp; notify matching donors
        </button>
        {profile?.latitude == null && (
          <p className="mt-2 text-xs text-slate-400 flex items-center gap-1">
            <MapPin className="h-3.5 w-3.5" />
            Your current location will be requested when you create the request.
          </p>
        )}
      </section>

      <section className="space-y-4">
        <h2 className="font-semibold text-slate-800">Requests</h2>
        {requests.length === 0 && (
          <p className="text-sm text-slate-500 bg-white border border-slate-200 rounded-xl p-6">
            No blood requests yet.
          </p>
        )}
        {requests.map((req) => {
          const reqResponses = responses.filter((r) => r.request_id === req.id);
          const potential = matchDonors(donors, req.blood_group, null).slice(0, 10);
          const isMine = req.user_id === profile?.user_id;
          return (
            <div key={req.id} className="bg-white rounded-xl border border-slate-200 shadow-sm p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="bg-red-600 text-white text-sm font-bold px-2.5 py-1 rounded-full">
                      {req.blood_group}
                    </span>
                    <h3 className="font-semibold text-slate-800">
                      {req.patient_name || 'Patient'} · {req.units_needed} unit(s)
                    </h3>
                    <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${
                      req.urgency === 'critical' ? 'bg-red-100 text-red-700'
                      : req.urgency === 'urgent' ? 'bg-amber-100 text-amber-700'
                      : 'bg-slate-100 text-slate-600'
                    }`}>
                      {req.urgency}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1.5">
                    {req.hospital && `${req.hospital} · `}{req.city && `${req.city} · `}
                    {new Date(req.created_at).toLocaleString()}
                  </p>
                  {req.notes && <p className="text-sm text-slate-600 mt-2">{req.notes}</p>}
                </div>
                <div className="flex items-center gap-2">
                  <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
                    req.status === 'open' ? 'bg-teal-100 text-teal-700'
                    : req.status === 'fulfilled' ? 'bg-emerald-100 text-emerald-700'
                    : 'bg-slate-100 text-slate-500'
                  }`}>
                    {req.status}
                  </span>
                  {isMine && req.status === 'open' && (
                    <>
                      <button
                        onClick={() => closeRequest(req.id, 'fulfilled')}
                        disabled={busy === req.id + 'fulfilled'}
                        className="text-xs font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-3 py-1.5 rounded-lg transition-colors"
                      >
                        Mark fulfilled
                      </button>
                      <button
                        onClick={() => closeRequest(req.id, 'cancelled')}
                        disabled={busy === req.id + 'cancelled'}
                        className="text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-lg transition-colors"
                      >
                        Cancel
                      </button>
                    </>
                  )}
                </div>
              </div>

              {reqResponses.length > 0 && (
                <div className="mt-4 border-t border-slate-100 pt-4">
                  <p className="text-xs font-semibold text-slate-600 uppercase tracking-wide mb-2">Donor responses</p>
                  <ul className="space-y-2">
                    {reqResponses.map((r) => {
                      const donor = profilesById.get(r.donor_user_id);
                      return (
                        <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 rounded-lg px-3 py-2">
                          <div>
                            <p className="text-sm font-medium text-slate-800">
                              {donor?.full_name || 'Donor'} {donor?.blood_group && `(${donor.blood_group})`}
                            </p>
                            {r.message && <p className="text-xs text-slate-500 flex items-center gap-1"><MessageSquare className="h-3 w-3" /> {r.message}</p>}
                          </div>
                          <div className="flex items-center gap-2">
                            <span className={`text-xs font-medium px-2 py-0.5 rounded-full flex items-center gap-1 ${
                              r.status === 'declined' ? 'bg-red-100 text-red-700'
                              : r.status === 'confirmed' ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-amber-100 text-amber-700'
                            }`}>
                              {r.status === 'declined' ? <XCircle className="h-3 w-3" />
                                : r.status === 'confirmed' ? <CheckCircle2 className="h-3 w-3" />
                                : <Clock className="h-3 w-3" />}
                              {r.status}
                            </span>
                            {donor?.phone && isMine && (
                              <a href={`tel:${donor.phone}`} className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-600" title="Call donor">
                                <Phone className="h-3.5 w-3.5" />
                              </a>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              {!isMine && req.status === 'open' && profile?.is_donor && (
                <div className="mt-4 border-t border-slate-100 pt-4 flex items-center gap-2">
                  <span className="text-xs text-slate-500 mr-1">Respond as donor:</span>
                  <button
                    onClick={() => respondTo(req.id, 'interested')}
                    disabled={busy === req.id + 'interested'}
                    className="text-xs font-medium text-teal-700 bg-teal-50 hover:bg-teal-100 px-3 py-1.5 rounded-lg transition-colors"
                  >
                    I'm available
                  </button>
                  <button
                    onClick={() => respondTo(req.id, 'confirmed')}
                    disabled={busy === req.id + 'confirmed'}
                    className="text-xs font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-3 py-1.5 rounded-lg transition-colors"
                  >
                    Confirm donation
                  </button>
                  <button
                    onClick={() => respondTo(req.id, 'declined')}
                    disabled={busy === req.id + 'declined'}
                    className="text-xs font-medium text-slate-500 bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-lg transition-colors"
                  >
                    Can't help
                  </button>
                </div>
              )}

              {isMine && potential.length > 0 && (
                <p className="mt-3 text-xs text-slate-400">
                  {potential.length} potential donor match(es) were notified. Responses appear above as they arrive.
                </p>
              )}
            </div>
          );
        })}
      </section>
    </div>
  );
}
