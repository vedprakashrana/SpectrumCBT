import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { LogOut, Menu, X, Crown, Lock, User as UserIcon, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function DashboardLayout({ title, subtitle, navItems, children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const practicePricing = user?.practicePricing || {};
  const practicePrice = practicePricing.priceInr || user?.practicePriceInr || 99;
  const compareAtPrice =
    practicePricing.compareAtPriceInr > practicePrice
      ? practicePricing.compareAtPriceInr
      : null;
  const isStudent = user?.role === 'student';
  const capabilities = user?.capabilities || {};
  const hasCustomPractice = Boolean(user?.hasCustomPractice ?? capabilities.customPractice);
  const hasPaidNotes = Boolean(user?.hasPaidNotes ?? capabilities.hasAnyPaidNotes);
  const hasPaidTestSeries = Boolean(user?.hasPaidTestSeries ?? capabilities.hasAnyPaidTestSeries);
  const isPremium = hasCustomPractice;
  const hasOtherEnrollments = !isPremium && (hasPaidNotes || hasPaidTestSeries);
  const expiryLabel = user?.entitlementExpiresAt
    ? new Date(user.entitlementExpiresAt).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : null;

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
                  {item.path === '/student/practice' && isStudent && !hasCustomPractice && (
                    <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                      <Lock className="h-2.5 w-2.5" />
                      PRO
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Right: Clickable Name Pill (opens Profile/Plan Modal) + Sign Out */}
          <div className="hidden lg:flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setProfileOpen(true)}
              title="View Profile & Membership Plan"
              className="inline-flex max-w-[170px] items-center gap-1.5 truncate whitespace-nowrap rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 ring-1 ring-inset ring-slate-200 transition hover:bg-slate-200/70"
            >
              <UserIcon className="h-3.5 w-3.5 shrink-0 text-blue-600" />
              <span className="truncate">{user?.role === 'admin' ? 'Admin' : user?.name}</span>
            </button>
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
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setProfileOpen(true);
                }}
                className="text-left text-xs"
              >
                <p className="font-bold text-slate-900">{user?.name}</p>
                <p className="text-blue-600 font-semibold">
                  {isStudent
                    ? isPremium
                      ? 'Premium Active'
                      : hasOtherEnrollments
                        ? 'Enrolled'
                        : `Free Plan • Upgrade ₹${practicePrice}`
                    : 'Admin'}
                </p>
              </button>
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
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-4 sm:px-6">
          <div>
            <h1 className="text-lg font-bold text-slate-900 sm:text-xl">{title}</h1>
            {subtitle && <p className="text-xs text-slate-500 sm:text-sm">{subtitle}</p>}
          </div>
          <div className="flex items-center gap-2">
            {isStudent &&
              (isPremium ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700 ring-1 ring-inset ring-emerald-200">
                  <Crown className="h-3.5 w-3.5 text-amber-500" />
                  Premium Active{expiryLabel ? ` • Till ${expiryLabel}` : ''}
                </span>
              ) : hasOtherEnrollments ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700 ring-1 ring-inset ring-blue-200">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Enrolled
                </span>
              ) : (
                <Link
                  to="/student/practice"
                  className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-800 ring-1 ring-inset ring-amber-200 transition hover:bg-amber-100"
                >
                  <Lock className="h-3 w-3" />
                  Free Plan • Upgrade ₹{practicePrice}
                  {compareAtPrice && (
                    <span className="line-through text-amber-600/75 font-medium">
                      ₹{compareAtPrice}
                    </span>
                  )}
                </Link>
              ))}
            <span className="hidden sm:inline-flex items-center rounded-full bg-cyan-50 px-3 py-1 text-xs font-semibold text-cyan-700 ring-1 ring-inset ring-cyan-600/20">
              {user?.role === 'admin' ? 'Admin Portal' : 'Student Portal'}
            </span>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6 lg:p-8">{children}</main>

      {/* Compact Profile & Plan Modal */}
      {profileOpen && (
        <div
          onClick={() => setProfileOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
          >
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">{user?.name}</h2>
                <p className="text-xs text-slate-500">{user?.email}</p>
              </div>
              <button
                type="button"
                onClick={() => setProfileOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
                <span className="font-semibold text-slate-600">Membership Plan</span>
                {user?.role === 'admin' ? (
                  <span className="font-bold text-blue-700">Administrator</span>
                ) : isPremium ? (
                  <span className="inline-flex items-center gap-1 font-bold text-emerald-700">
                    <Crown className="h-3.5 w-3.5 text-amber-500" />
                    Premium Active
                  </span>
                ) : hasOtherEnrollments ? (
                  <span className="inline-flex items-center gap-1 font-bold text-blue-700">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Enrolled
                  </span>
                ) : (
                  <Link
                    to="/student/practice"
                    onClick={() => setProfileOpen(false)}
                    className="font-bold text-amber-700 hover:underline"
                  >
                    Free Plan • Upgrade ₹{practicePrice}
                  </Link>
                )}
              </div>

              {isStudent && (
                <>
                  <div>
                    <p className="mb-1.5 font-semibold text-slate-700">Granted Capabilities</p>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        { label: 'Custom Practice', active: hasCustomPractice },
                        { label: 'Paid Notes', active: hasPaidNotes },
                        { label: 'Paid Test Series', active: hasPaidTestSeries },
                      ].map((cap) => (
                        <span
                          key={cap.label}
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            cap.active
                              ? 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200'
                              : 'bg-slate-100 text-slate-400 ring-1 ring-inset ring-slate-200'
                          }`}
                        >
                          {cap.active ? (
                            <CheckCircle2 className="h-3 w-3" />
                          ) : (
                            <Lock className="h-3 w-3" />
                          )}
                          {cap.label}
                        </span>
                      ))}
                    </div>
                    {expiryLabel && (
                      <p className="mt-1.5 text-[11px] text-slate-500">
                        Admin grant valid until <span className="font-semibold text-slate-700">{expiryLabel}</span>
                      </p>
                    )}
                  </div>

                  <div>
                    <p className="mb-1.5 font-semibold text-slate-700">
                      Active Enrollments ({(user?.activeEnrollments || []).length})
                    </p>
                    {(user?.activeEnrollments || []).length === 0 ? (
                      <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-3 text-slate-500">
                        No active enrollments yet.
                      </p>
                    ) : (
                      <div className="max-h-32 space-y-1.5 overflow-y-auto">
                        {(user?.activeEnrollments || []).map((en, i) => (
                          <div
                            key={i}
                            className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5"
                          >
                            <span className="truncate font-semibold text-slate-800">{en.title}</span>
                            <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-bold text-emerald-700">
                              <CheckCircle2 className="h-3 w-3" />
                              {en.type}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <p className="mb-1.5 font-semibold text-slate-700">Recent Payments</p>
                    {(user?.recentPayments || []).length === 0 ? (
                      <p className="text-slate-500">No payment transactions yet.</p>
                    ) : (
                      <div className="max-h-28 space-y-1.5 overflow-y-auto">
                        {(user?.recentPayments || []).map((po) => (
                          <div
                            key={po._id}
                            className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5"
                          >
                            <span className="font-semibold text-slate-700">
                              ₹{po.amount} • {po.purchaseType?.replace('_', ' ')}
                            </span>
                            <span
                              className={`font-bold ${
                                po.status === 'PAID' || po.status === 'APPROVED'
                                  ? 'text-emerald-700'
                                  : po.status === 'PENDING'
                                    ? 'text-amber-700'
                                    : 'text-slate-500'
                              }`}
                            >
                              {po.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
