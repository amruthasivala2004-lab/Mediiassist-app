import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Pill, Droplet, MapPin, Bell, HeartPulse, Shield, ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { haversineKm } from '../utils/geo';

type Stats = {
  medicines: number;
  pharmacies: number;
  openRequests: number;
  unreadNotifications: number;
  nearbyPharmacies: number;
};

export default function Dashboard() {
  const { profile } = useAuth();
  const [stats, setStats] = useState<Stats | null>(null);

  useEffect(() => {
    (async () => {
      const [medicines, pharmacies, requests, notifications] = await Promise.all([
        supabase.from('medicines').select('id', { count: 'exact', head: true }),
        supabase.from('pharmacies').select('id', { count: 'exact', head: true }),
        supabase.from('blood_requests').select('id', { count: 'exact', head: true }).eq('status', 'open'),
        supabase.from('notifications').select('id', { count: 'exact', head: true })
          .eq('user_id', profile?.user_id ?? '').eq('is_read', false),
      ]);
      let nearbyPharmacies = 0;
      if (profile?.latitude != null && profile?.longitude != null) {
        const { data } = await supabase.from('pharmacies').select('latitude, longitude').eq('is_active', true);
        nearbyPharmacies = (data ?? []).filter(
          (p) => haversineKm(profile.latitude!, profile.longitude!, p.latitude, p.longitude) <= 10
        ).length;
      }
      setStats({
        medicines: medicines.count ?? 0,
        pharmacies: pharmacies.count ?? 0,
        openRequests: requests.count ?? 0,
        unreadNotifications: notifications.count ?? 0,
        nearbyPharmacies,
      });
    })();
  }, [profile?.user_id, profile?.latitude, profile?.longitude]);

  const cards = [
    { to: '/medicines', label: 'Search Medicines', desc: 'Find medicines, check availability and alternatives', icon: Pill, color: 'bg-teal-600' },
    { to: '/pharmacies', label: 'Nearby Pharmacies', desc: 'Pharmacies close to you with live stock', icon: MapPin, color: 'bg-emerald-600' },
    { to: '/blood', label: 'Find Blood Donors', desc: 'Match donors by blood group and distance', icon: Droplet, color: 'bg-red-600' },
    { to: '/requests', label: 'Emergency Requests', desc: 'Create and track urgent blood requests', icon: HeartPulse, color: 'bg-rose-600' },
    { to: '/notifications', label: 'Notifications', desc: 'Donor responses and request updates', icon: Bell, color: 'bg-amber-600' },
  ];

  return (
    <div className="space-y-8">
      <section className="bg-gradient-to-br from-teal-700 to-teal-900 text-white rounded-2xl p-8">
        <h1 className="text-2xl md:text-3xl font-bold mb-2">
          Welcome{profile?.full_name ? `, ${profile.full_name.split(' ')[0]}` : ''}!
        </h1>
        <p className="text-teal-100 max-w-2xl">
          A smart location-based system for drug availability and rapid blood donor mobilization.
          {profile?.is_donor && profile?.is_available && (
            <span className="block mt-2 text-sm bg-teal-800/60 inline-block px-3 py-1 rounded-full">
              Thank you for being an available donor — you'll be notified of matching requests.
            </span>
          )}
        </p>
      </section>

      <section className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: 'Medicines in catalogue', value: stats?.medicines },
          { label: 'Partner pharmacies', value: stats?.pharmacies },
          { label: 'Open blood requests', value: stats?.openRequests },
          { label: 'Unread notifications', value: stats?.unreadNotifications },
        ].map(({ label, value }) => (
          <div key={label} className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
            <p className="text-3xl font-bold text-teal-700">{value ?? '—'}</p>
            <p className="text-xs text-slate-500 mt-1">{label}</p>
          </div>
        ))}
      </section>

      <section>
        <h2 className="text-lg font-semibold text-slate-800 mb-4">What would you like to do?</h2>
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {cards.map(({ to, label, desc, icon: Icon, color }) => (
            <Link
              key={to}
              to={to}
              className="group bg-white rounded-xl border border-slate-200 p-5 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all"
            >
              <div className={`inline-flex p-2.5 rounded-lg ${color} mb-3`}>
                <Icon className="h-6 w-6 text-white" />
              </div>
              <div className="flex items-center gap-2">
                <h3 className="font-semibold text-slate-800">{label}</h3>
                <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-teal-600 group-hover:translate-x-0.5 transition-all" />
              </div>
              <p className="text-sm text-slate-500 mt-1">{desc}</p>
            </Link>
          ))}
        </div>
      </section>

      {profile?.is_admin && (
        <section>
          <Link
            to="/admin"
            className="flex items-center gap-3 bg-slate-800 text-white rounded-xl p-5 hover:bg-slate-700 transition-colors"
          >
            <Shield className="h-6 w-6" />
            <div>
              <h3 className="font-semibold">Admin Dashboard</h3>
              <p className="text-sm text-slate-300">Manage catalogue, pharmacies, stock and requests</p>
            </div>
          </Link>
        </section>
      )}
    </div>
  );
}
