import { useState, useEffect } from 'react';
import { Home, Pill, ClipboardList, Stethoscope, User, Users, CalendarDays, Sun, Moon } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';

export default function Navigation({ user, onLogout }) {
  const location = useLocation();
  const [darkMode, setDarkMode] = useState(() => {
    return localStorage.getItem('theme') === 'dark';
  });

  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('theme', 'light');
    }
  }, [darkMode]);

  const navItems = [
    { path: '/', icon: Home, label: 'Home' },
    { path: '/medications', icon: Pill, label: 'Meds' },
    { path: '/tracker', icon: ClipboardList, label: 'Tracker' },
    { path: '/history', icon: CalendarDays, label: 'History' },
    { path: '/doctor', icon: Stethoscope, label: 'Doctor' },
    { path: '/family', icon: Users, label: 'Family' },
    { path: '/profile', icon: User, label: 'Profile' },
  ];

  return (
    <>
      <nav className="hidden md:block bg-white border-b-2 border-border shadow-sm">
        <div className="max-w-7xl mx-auto px-6 py-4">
          <div className="flex items-center gap-8">
            <div className="flex items-center gap-3 mr-auto">
              <Pill className="w-10 h-10 text-primary" />
              <h1 className="text-3xl font-bold font-lexend text-primary tracking-tight">MedBuddy</h1>
            </div>
            <div className="flex items-center gap-6">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = location.pathname === item.path;
                return (
                  <Link
                    key={item.path}
                    to={item.path}
                    data-testid={`nav-${item.label.toLowerCase()}`}
                    className={`flex items-center gap-2 text-lg font-medium transition-colors ${isActive ? 'text-primary' : 'text-muted hover:text-primary'
                      }`}
                  >
                    <Icon className="w-6 h-6" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
              {/* Dark Mode Toggle */}
              <button
                onClick={() => setDarkMode(!darkMode)}
                className="ml-2 p-2.5 rounded-full bg-primary/10 border-2 border-primary/20 hover:bg-primary/20 transition-all"
                title={darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                data-testid="dark-mode-toggle"
              >
                {darkMode ? <Sun className="w-7 h-7 text-amber-400" /> : <Moon className="w-7 h-7 text-primary" />}
              </button>
            </div>
          </div>
        </div>
      </nav>

      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t-2 border-border shadow-lg z-40">
        <div className="flex items-center justify-around h-20 px-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = location.pathname === item.path;
            return (
              <Link
                key={item.path}
                to={item.path}
                data-testid={`nav-${item.label.toLowerCase()}`}
                className={`flex flex-col items-center gap-1 min-w-[48px] transition-colors ${isActive ? 'text-primary' : 'text-muted'
                  }`}
              >
                <Icon className="w-7 h-7" />
                <span className="text-xs font-medium">{item.label}</span>
              </Link>
            );
          })}
          {/* Dark Mode Toggle - Mobile */}
          <button
            onClick={() => setDarkMode(!darkMode)}
            className="flex flex-col items-center gap-1 min-w-[48px]"
            title={darkMode ? 'Light' : 'Dark'}
          >
            {darkMode ? <Sun className="w-7 h-7 text-amber-400" /> : <Moon className="w-7 h-7 text-muted" />}
            <span className="text-xs font-medium text-muted">{darkMode ? 'Light' : 'Dark'}</span>
          </button>
        </div>
      </nav>
    </>
  );
}