import { useState, type ReactNode } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  Pill, Droplet, MapPin, Bell, LayoutDashboard, User, LogOut, Menu, X, HeartPulse, Shield,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const navItems = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/medicines', label: 'Medicines', icon: Pill },
  { to: '/pharmacies', label: 'Nearby Pharmacies', icon: MapPin },
  { to: '/blood', label: 'Blood Donors', icon: Droplet },
  { to: '/requests', label: 'Blood Requests', icon: HeartPulse },
  { to: '/notifications', label: 'Notifications', icon: Bell },
  { to: '/profile', label: 'My Profile', icon: User },
];

export default function Layout({ children }: { children: ReactNode }) {
  const { profile, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();

  async function handleSignOut() {
    await signOut();
    navigate('/auth');
  }

  const items = profile?.is_admin
    ? [...navItems, { to: '/admin', label: 'Admin Dashboard', icon: Shield }]
    : navItems;

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-teal-700 text-white shadow-md sticky top-0 z-40">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          <NavLink to="/" className="flex items-center gap-2 font-bold text-lg">
            <HeartPulse className="h-6 w-6" />
            MediAssist
          </NavLink>
          <nav className="hidden md:flex items-center gap-1">
            {items.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                    isActive ? 'bg-teal-600 text-white' : 'text-teal-100 hover:bg-teal-600/50'
                  }`
                }
              >
                <Icon className="h-4 w-4" />
                {label}
              </NavLink>
            ))}
            <button
              onClick={handleSignOut}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium text-teal-100 hover:bg-teal-600/50 transition-colors"
            >
              <LogOut className="h-4 w-4" />
              Sign out
            </button>
          </nav>
          <button className="md:hidden p-2" onClick={() => setOpen(!open)} aria-label="Toggle menu">
            {open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
        </div>
        {open && (
          <nav className="md:hidden border-t border-teal-600 px-4 pb-4 flex flex-col gap-1">
            {items.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                onClick={() => setOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm font-medium ${
                    isActive ? 'bg-teal-600 text-white' : 'text-teal-100'
                  }`
                }
              >
                <Icon className="h-4 w-4" />
                {label}
              </NavLink>
            ))}
            <button onClick={handleSignOut} className="flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm font-medium text-teal-100">
              <LogOut className="h-4 w-4" />
              Sign out
            </button>
          </nav>
        )}
      </header>
      <main className="max-w-6xl mx-auto px-4 py-6">{children}</main>
      <footer className="border-t border-slate-200 py-4 text-center text-xs text-slate-500">
        Medicine alternatives and stock information are informational only — always confirm with a
        registered pharmacist or doctor. Potential donors are not confirmed until they respond.
      </footer>
    </div>
  );
}
