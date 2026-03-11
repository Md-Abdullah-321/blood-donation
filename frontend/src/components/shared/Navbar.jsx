import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import LanguageSwitcher from './LanguageSwitcher';
import NotificationPanel from './NotificationPanel';

const navLinkClass = ({ isActive }) =>
  `rounded-full px-3 py-1.5 text-sm font-medium transition ${
    isActive ? 'bg-blood-100 text-blood-800' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-800'
  }`;

export default function Navbar() {
  const { t } = useTranslation();
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  const closeMenu = () => setMenuOpen(false);

  const handleLogout = () => {
    logout();
    closeMenu();
    navigate('/login');
  };

  return (
    <header className="sticky top-0 z-40 border-b border-white/30 bg-white/80 backdrop-blur-xl">
      <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-3 px-4 py-3 md:px-6">
        <Link to="/requests" className="flex items-center gap-3" onClick={closeMenu}>
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blood-600 to-blood-800 text-sm font-bold text-white">
            BD
          </div>
          <div className="hidden sm:block">
            <p className="text-sm font-semibold text-slate-800">{t('app.name')}</p>
            <p className="text-xs text-slate-500">{t('app.tagline')}</p>
          </div>
        </Link>

        <nav className="hidden items-center gap-1 md:flex">
          <NavLink to="/requests" className={navLinkClass}>
            {t('nav.browseRequests')}
          </NavLink>
          {user ? (
            <>
              <NavLink to="/requests/new" className={navLinkClass}>
                {t('nav.postRequest')}
              </NavLink>
              <NavLink to="/dashboard" className={navLinkClass}>
                {t('nav.dashboard')}
              </NavLink>
              {user.role === 'admin' ? (
                <NavLink to="/admin" className={navLinkClass}>
                  {t('nav.admin')}
                </NavLink>
              ) : null}
            </>
          ) : null}
        </nav>

        <div className="hidden items-center gap-2 md:flex">
          <LanguageSwitcher />
          {user ? <NotificationPanel user={user} /> : null}
          {user ? (
            <>
              <div className="hidden rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-600 lg:block">
                <span className="font-semibold text-slate-800">{user.name}</span> - {user.blood_group}
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="rounded-full bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700"
              >
                {t('nav.logout')}
              </button>
            </>
          ) : (
            <>
              <Link to="/login" className="rounded-full px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100">
                {t('nav.login')}
              </Link>
              <Link to="/register" className="rounded-full bg-blood-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blood-800">
                {t('nav.register')}
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 md:hidden"
          onClick={() => setMenuOpen((prev) => !prev)}
          aria-label={menuOpen ? t('nav.closeMenu') : t('nav.menu')}
        >
          <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24">
            {menuOpen ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
          </svg>
        </button>
      </div>

      {menuOpen ? (
        <div className="border-t border-slate-200 bg-white px-4 py-4 md:hidden">
          <div className="mb-3">
            <LanguageSwitcher />
          </div>
          <div className="grid gap-2">
            <NavLink to="/requests" className={navLinkClass} onClick={closeMenu}>
              {t('nav.browseRequests')}
            </NavLink>
            {user ? (
              <>
                <NavLink to="/requests/new" className={navLinkClass} onClick={closeMenu}>
                  {t('nav.postRequest')}
                </NavLink>
                <NavLink to="/dashboard" className={navLinkClass} onClick={closeMenu}>
                  {t('nav.dashboard')}
                </NavLink>
                {user.role === 'admin' ? (
                  <NavLink to="/admin" className={navLinkClass} onClick={closeMenu}>
                    {t('nav.admin')}
                  </NavLink>
                ) : null}
                <button
                  type="button"
                  onClick={handleLogout}
                  className="rounded-full bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
                >
                  {t('nav.logout')}
                </button>
              </>
            ) : (
              <>
                <Link to="/login" onClick={closeMenu} className="rounded-full border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700">
                  {t('nav.login')}
                </Link>
                <Link to="/register" onClick={closeMenu} className="rounded-full bg-blood-700 px-4 py-2 text-sm font-semibold text-white">
                  {t('nav.register')}
                </Link>
              </>
            )}
          </div>
        </div>
      ) : null}
    </header>
  );
}
