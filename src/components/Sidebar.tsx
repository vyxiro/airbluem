import { useState } from 'react';
import { Home, Info, Search, LayoutGrid, Library, Settings, Sun, Moon } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { DisclaimerModal } from './DisclaimerModal';
import { AirBluemPrismIcon } from './AirBluemLogo';

const DESTINATIONS = [
  { path: '/home', label: 'Home', icon: Home },
  { path: '/search', label: 'Search', icon: Search },
  { path: '/explore', label: 'Discover', icon: LayoutGrid },
  { path: '/library', label: 'Library', icon: Library },
  { path: '/settings', label: 'Settings', icon: Settings },
];

export function Sidebar() {
  const location = useLocation();
  const navigate = useNavigate();
  const { state, updateSettings } = useApp();
  const [disclaimerOpen, setDisclaimerOpen] = useState(false);
  const currentTheme = state?.settings.theme || 'dark';
  const isLight = currentTheme === 'light';
  const cycleTheme = () => {
    const order = ['dark', 'amoled', 'nothing', 'light'] as const;
    const next = order[(order.indexOf(currentTheme as (typeof order)[number]) + 1) % order.length];
    void updateSettings({ theme: next });
  };

  const isActive = (path: string) => {
    if (path === '/home' && location.pathname === '/') return true;
    return location.pathname === path || location.pathname.startsWith(`${path}/`);
  };

  return (
    <>
      <aside className="sidebar-rail" aria-label="Primary Navigation">
        <button
          type="button"
          onClick={() => navigate('/home')}
          title="AirBluem"
          style={{
            background: 'transparent',
            border: 'none',
            cursor: 'pointer',
            padding: 4,
          }}
        >
          <AirBluemPrismIcon size={40} />
        </button>

        <nav className="sidebar-nav-list">
          {DESTINATIONS.map(({ path, label, icon: Icon }) => {
            const active = isActive(path);
            return (
              <button
                key={path}
                type="button"
                className={`rail-item${active ? ' active' : ''}`}
                onClick={() => navigate(path)}
                aria-label={label}
                aria-current={active ? 'page' : undefined}
              >
                <span className="rail-icon-pill">
                  <Icon size={19} strokeWidth={active ? 2.3 : 1.8} />
                </span>
                <span className="rail-label">{label}</span>
              </button>
            );
          })}
        </nav>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, alignItems: 'center' }}>
          <button
            type="button"
            className="icon-circle"
            onClick={cycleTheme}
            title={`Theme: ${currentTheme} (click to switch)`}
            aria-label="Cycle UI theme"
          >
            {isLight ? <Moon size={16} /> : <Sun size={16} />}
          </button>
          <button
            type="button"
            className="icon-circle"
            onClick={() => setDisclaimerOpen(true)}
            title="Disclaimer"
            aria-label="Disclaimer"
          >
            <Info size={16} />
          </button>
        </div>
      </aside>

      <DisclaimerModal open={disclaimerOpen} onClose={() => setDisclaimerOpen(false)} />

      <nav className="bottom-nav" aria-label="Mobile Navigation">
        {DESTINATIONS.map(({ path, label, icon: Icon }) => {
          const active = isActive(path);
          return (
            <button
              key={path}
              type="button"
              className={`bottom-nav-btn${active ? ' active' : ''}`}
              onClick={() => navigate(path)}
              aria-label={label}
              aria-current={active ? 'page' : undefined}
            >
              <Icon size={19} strokeWidth={active ? 2.3 : 1.8} />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
