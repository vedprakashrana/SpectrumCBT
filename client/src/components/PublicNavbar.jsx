import { Link, useLocation } from 'react-router-dom';

export default function PublicNavbar() {
  const location = useLocation();

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white shadow-xs">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
        {/* Left: Spectrum CBT Logo + Institute Name */}
        <Link to="/" className="flex items-center gap-2.5 shrink-0">
          <img
            src="/spectrum-logo.jpg"
            alt="Spectrum Career Institute, Giridih"
            className="h-10 w-10 rounded-full object-cover ring-1 ring-slate-200"
          />
          <div>
            <div className="text-xl font-extrabold tracking-tight text-[#0f3460] leading-none">
              Spectrum <span className="text-cyan-600">CBT</span>
            </div>
            <div className="mt-1 h-[2px] w-full rounded-full bg-gradient-to-r from-amber-500 via-cyan-500 to-blue-700" />
            <span className="mt-0.5 block text-[10px] font-medium text-slate-500">
              Spectrum Career Institute, Giridih
            </span>
          </div>
        </Link>

        {/* Right: Login (outlined) & Register (blue-to-cyan gradient) */}
        <div className="flex items-center gap-2.5 shrink-0">
          <Link
            to="/login"
            className={`rounded-lg border px-4 py-1.5 text-sm font-semibold transition ${
              location.pathname === '/login'
                ? 'border-[#0f3460] bg-slate-100 text-[#0f3460]'
                : 'border-[#0f3460] text-[#0f3460] hover:bg-slate-50'
            }`}
          >
            Login
          </Link>
          <Link
            to="/register"
            className="rounded-lg bg-gradient-to-r from-blue-600 to-cyan-600 px-4 py-1.5 text-sm font-semibold text-white shadow-xs transition hover:from-blue-700 hover:to-cyan-700"
          >
            Register
          </Link>
        </div>
      </div>
    </header>
  );
}
