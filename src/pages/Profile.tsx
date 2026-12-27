import { useState, type FormEvent } from 'react';
import { User, Loader2, MapPin, Droplet, Save, ShieldCheck } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { getCurrentLocation } from '../utils/geo';

const BLOOD_GROUPS = ['', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

export default function Profile() {
  const { profile, refreshProfile } = useAuth();
  const [saving, setSaving] = useState(false);
  const [locating, setLocating] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const [form, setForm] = useState({
    full_name: profile?.full_name ?? '',
    phone: profile?.phone ?? '',
    city: profile?.city ?? '',
    blood_group: profile?.blood_group ?? '',
    is_donor: profile?.is_donor ?? false,
    is_available: profile?.is_available ?? true,
    last_donation_date: profile?.last_donation_date ?? '',
  });

  const userId = profile?.user_id;

  if (!profile || !userId) return null;

  async function save(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    await supabase
      .from('profiles')
      .update({
        full_name: form.full_name,
        phone: form.phone,
        city: form.city,
        blood_group: form.blood_group,
        is_donor: form.is_donor,
        is_available: form.is_available,
        last_donation_date: form.last_donation_date || null,
        updated_at: new Date().toISOString(),
      })
      .eq('user_id', userId);
    await refreshProfile();
    setSaving(false);
    setMessage('Profile saved.');
  }

  async function saveLocation() {
    setLocating(true);
    setMessage(null);
    try {
      const pos = await getCurrentLocation();
      await supabase
        .from('profiles')
        .update({ latitude: pos.lat, longitude: pos.lng })
        .eq('user_id', userId);
      await refreshProfile();
      setMessage('Location saved — donor matching and pharmacy search now use it.');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not get your location.');
    } finally {
      setLocating(false);
    }
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
          <User className="h-6 w-6 text-teal-700" />
          My Profile
        </h1>
        <p className="text-slate-500 text-sm mt-1">
          Your blood group, donor status and location power smart matching.
        </p>
      </div>

      <form onSubmit={save} className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
        <div className="grid md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Full name</label>
            <input
              value={form.full_name}
              onChange={(e) => setForm({ ...form, full_name: e.target.value })}
              className="w-full border border-slate-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Phone</label>
            <input
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full border border-slate-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">City</label>
            <input
              value={form.city}
              onChange={(e) => setForm({ ...form, city: e.target.value })}
              className="w-full border border-slate-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Blood group</label>
            <select
              value={form.blood_group}
              onChange={(e) => setForm({ ...form, blood_group: e.target.value })}
              className="w-full border border-slate-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500"
            >
              {BLOOD_GROUPS.map((g) => <option key={g} value={g}>{g || 'Not set'}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Last donation date</label>
            <input
              type="date"
              value={form.last_donation_date ?? ''}
              onChange={(e) => setForm({ ...form, last_donation_date: e.target.value })}
              className="w-full border border-slate-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>
        </div>

        <div className="space-y-2">
          <label className="flex items-center gap-3 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={form.is_donor}
              onChange={(e) => setForm({ ...form, is_donor: e.target.checked })}
              className="h-4 w-4 text-red-600"
            />
            <Droplet className="h-4 w-4 text-red-600" />
            I am a blood donor
          </label>
          <label className="flex items-center gap-3 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={form.is_available}
              onChange={(e) => setForm({ ...form, is_available: e.target.checked })}
              className="h-4 w-4 text-teal-600"
            />
            I am available to be notified of matching requests
          </label>
        </div>

        <div className="border-t border-slate-100 pt-4">
          <p className="text-sm font-medium text-slate-700 flex items-center gap-2 mb-2">
            <MapPin className="h-4 w-4 text-teal-700" />
            Saved location
            {profile.latitude != null ? (
              <span className="text-xs font-normal text-slate-500">
                {profile.latitude.toFixed(4)}, {profile.longitude?.toFixed(4)}
              </span>
            ) : (
              <span className="text-xs font-normal text-amber-600">not set</span>
            )}
          </p>
          <button
            type="button"
            onClick={saveLocation}
            disabled={locating}
            className="inline-flex items-center gap-2 text-sm font-medium text-teal-700 bg-teal-50 hover:bg-teal-100 px-4 py-2 rounded-lg transition-colors disabled:opacity-60"
          >
            {locating ? <Loader2 className="h-4 w-4 animate-spin" /> : <MapPin className="h-4 w-4" />}
            Save my current GPS location
          </button>
        </div>

        {message && (
          <p className="text-sm text-teal-700 bg-teal-50 border border-teal-200 rounded-lg px-3 py-2">{message}</p>
        )}

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white font-medium px-5 py-2.5 rounded-lg transition-colors"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Save profile
        </button>

        {profile.is_admin && (
          <p className="text-xs text-slate-400 flex items-center gap-1.5 pt-2 border-t border-slate-100">
            <ShieldCheck className="h-4 w-4" /> This account has admin access.
          </p>
        )}
      </form>
    </div>
  );
}
