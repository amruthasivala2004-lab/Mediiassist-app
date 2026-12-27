import { useCallback, useEffect, useState } from 'react';
import { Bell, Loader2, CheckCheck } from 'lucide-react';
import { supabase, type AppNotification } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';

export default function Notifications() {
  const { profile } = useAuth();
  const [items, setItems] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!profile?.user_id) return;
    const { data } = await supabase
      .from('notifications')
      .select('*')
      .eq('user_id', profile.user_id)
      .order('created_at', { ascending: false });
    setItems(data ?? []);
    setLoading(false);
  }, [profile?.user_id]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!profile?.user_id) return;
    const channel = supabase
      .channel('notifications-live')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${profile.user_id}` },
        load
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [profile?.user_id, load]);

  async function markAllRead() {
    await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('user_id', profile?.user_id ?? '')
      .eq('is_read', false);
    load();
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
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
            <Bell className="h-6 w-6 text-teal-700" />
            Notifications
          </h1>
          <p className="text-slate-500 text-sm mt-1">
            Blood request alerts and donor responses arrive here in real time.
          </p>
        </div>
        {items.some((n) => !n.is_read) && (
          <button
            onClick={markAllRead}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-teal-700 bg-teal-50 hover:bg-teal-100 px-4 py-2 rounded-lg transition-colors"
          >
            <CheckCheck className="h-4 w-4" />
            Mark all read
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <p className="text-sm text-slate-500 bg-white border border-slate-200 rounded-xl p-6">
          No notifications yet. When someone creates a blood request matching your profile, or a
          donor responds to your request, you'll see it here.
        </p>
      ) : (
        <ul className="space-y-3">
          {items.map((n) => (
            <li
              key={n.id}
              className={`rounded-xl border p-4 shadow-sm transition-colors ${
                n.is_read ? 'bg-white border-slate-200' : 'bg-teal-50 border-teal-200'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className={`font-medium ${n.is_read ? 'text-slate-700' : 'text-teal-800'}`}>{n.title}</p>
                  <p className="text-sm text-slate-600 mt-0.5">{n.body}</p>
                  <p className="text-xs text-slate-400 mt-1.5">{new Date(n.created_at).toLocaleString()}</p>
                </div>
                {!n.is_read && <span className="h-2.5 w-2.5 rounded-full bg-teal-600 mt-1.5" />}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
