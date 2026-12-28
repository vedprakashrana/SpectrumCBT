import { Link, useLocation } from 'react-router-dom';

export default function PublicNavbar() {
  const location = useLocation();

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white shadow-xs">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-2.5 sm:px-6 sm:py-3">
        {/* Left: Spectrum CBT Logo + Institute Name */}
        <Link to="/" className="flex min-w-0 items-center gap-2 sm:gap-2.5">
          <img
            src="/spectrum-logo.jpg"
            alt="Spectrum Career Institute, Giridih"
            className="h-8 w-8 shrink-0 rounded-full object-cover ring-1 ring-slate-200 sm:h-10 sm:w-10"
          />
          <div className="min-w-0">
            <div className="truncate text-base font-extrabold tracking-tight text-[#0f3460] leading-none sm:text-xl">
              Spectrum <span className="text-cyan-600">CBT</span>
            </div>
            <div className="mt-1 h-[2px] w-full rounded-full bg-gradient-to-r from-amber-500 via-cyan-500 to-blue-700" />
            <span className="mt-0.5 block truncate text-[9px] font-medium text-slate-500 sm:text-[10px]">
              Spectrum Career Institute, Giridih
            </span>
          </div>
        </Link>

        {/* Right: Login (outlined) & Register (blue-to-cyan gradient) */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
          <Link
            to="/login"
            className={`whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition sm:px-4 sm:text-sm ${
              location.pathname === '/login'
                ? 'border-[#0f3460] bg-slate-100 text-[#0f3460]'
                : 'border-[#0f3460] text-[#0f3460] hover:bg-slate-50'
            }`}
          >
            Login
          </Link>
          <Link
            to="/register"
            className="whitespace-nowrap rounded-lg bg-gradient-to-r from-blue-600 to-cyan-600 px-2.5 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:from-blue-700 hover:to-cyan-700 sm:px-4 sm:text-sm"
          >
            Register
          </Link>
        </div>
      </div>
    </header>
  );
}
