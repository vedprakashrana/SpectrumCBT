import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { LogOut, Menu, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function DashboardLayout({ title, subtitle, navItems, children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-screen flex flex-col overflow-x-clip bg-slate-50">
      {/* Sticky White Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md shadow-xs">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-2.5 sm:gap-4 sm:px-6 sm:py-3">
          {/* Left: Logo + Wordmark */}
          <Link to="/" className="flex min-w-0 items-center gap-2 sm:gap-2.5">
            <img
              src="/spectrum-logo.jpg"
              alt="Spectrum Career Institute, Giridih"
              className="h-8 w-8 shrink-0 rounded-full object-cover ring-1 ring-slate-200 sm:h-9 sm:w-9"
            />
            <div className="min-w-0">
              <div className="truncate text-base font-extrabold tracking-tight text-[#0f3460] leading-none sm:text-lg">
                Spectrum <span className="text-cyan-600">CBT</span>
              </div>
              <div className="mt-1 h-[2px] w-full rounded-full bg-gradient-to-r from-amber-500 via-cyan-500 to-blue-700" />
              <span className="mt-0.5 block truncate text-[9px] font-medium text-slate-500 sm:text-[10px]">
                Spectrum Career Institute, Giridih
              </span>
            </div>
          </Link>

          {/* Center: Single-line Pill/Tab Navigation Links */}
          <nav className="hidden lg:flex items-center gap-1.5 xl:gap-2">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = location.pathname === item.path;
              return (
                <Link
                  key={item.label}
                  to={item.path}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-[13px] transition ${
                    isActive
                      ? 'bg-blue-50 text-blue-700 font-semibold ring-1 ring-inset ring-blue-200/80 shadow-2xs'
                      : 'font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          {/* Right: Subtle Role Badge + Clean Outlined Sign Out */}
          <div className="hidden lg:flex items-center gap-2.5 shrink-0">
            <span
              title={`${user?.name} (${user?.role})`}
              className="max-w-[140px] truncate whitespace-nowrap rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 ring-1 ring-inset ring-slate-200"
            >
              {user?.role === 'admin' ? 'Admin' : user?.name}
            </span>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-slate-400 hover:bg-slate-50"
            >
              <LogOut className="h-3.5 w-3.5 shrink-0" />
              Sign Out
            </button>
          </div>

          {/* Mobile Menu Toggle */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-100 lg:hidden"
            aria-label="Toggle navigation"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {/* Mobile Dropdown Menu */}
        {mobileMenuOpen && (
          <div className="border-t border-slate-100 bg-white px-4 py-4 space-y-2 lg:hidden">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = location.pathname === item.path;
              return (
                <Link
                  key={item.label}
                  to={item.path}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold ${
                    isActive
                      ? 'bg-[#0f3460] text-white'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                  {item.badge && (
                    <span className="ml-auto rounded-full bg-cyan-100 px-2 py-0.5 text-[10px] font-bold text-cyan-800">
                      {item.badge}
                    </span>
                  )}
                </Link>
              );
            })}
            <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3">
              <div className="text-xs">
                <p className="font-bold text-slate-900">{user?.name}</p>
                <p className="text-slate-500 capitalize">{user?.role}</p>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#0f3460] px-3 py-1.5 text-xs font-semibold text-[#0f3460]"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Page Subheader */}
      <div className="border-b border-slate-200/80 bg-white/70">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6">
          <div>
            <h1 className="text-lg font-bold text-slate-900 sm:text-xl">{title}</h1>
            {subtitle && <p className="text-xs text-slate-500 sm:text-sm">{subtitle}</p>}
          </div>
          <span className="hidden sm:inline-flex items-center rounded-full bg-cyan-50 px-3 py-1 text-xs font-semibold text-cyan-700 ring-1 ring-inset ring-cyan-600/20">
            {user?.role === 'admin' ? 'Admin Portal' : 'Student Portal'}
          </span>
        </div>
      </div>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
    </div>
  );
}
