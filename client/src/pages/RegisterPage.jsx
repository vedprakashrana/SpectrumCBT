import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Lock,
  Mail,
  User,
  Target,
  ArrowRight,
  ShieldCheck,
  RefreshCw,
} from 'lucide-react';
import PublicNavbar from '../components/PublicNavbar';
import { useAuth } from '../context/AuthContext';

const EXAM_OPTIONS = [
  { value: 'JEE_MAIN', label: 'JEE' },
  { value: 'NEET', label: 'NEET' },
];

export default function RegisterPage() {
  const { register, verifyOtp, resendOtp } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [targetExam, setTargetExam] = useState('JEE_MAIN');
  const [error, setError] = useState('');
  const [infoMessage, setInfoMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // OTP Verification state
  const [step, setStep] = useState('form'); // 'form' | 'otp'
  const [verifyEmail, setVerifyEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  // Support redirect from LoginPage for unverified students
  useEffect(() => {
    const verifyParam = searchParams.get('verify');
    const emailParam = searchParams.get('email');
    if (verifyParam === '1' && emailParam) {
      setVerifyEmail(emailParam);
      setStep('otp');
      setInfoMessage('Please enter the 6-digit OTP sent to your email, or click Resend OTP.');
    }
  }, [searchParams]);

  // 60-second cooldown timer for Resend OTP
  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setInfoMessage('');
    setSubmitting(true);
    try {
      const data = await register({ name, email, password, targetExam });
      if (data?.requiresVerification) {
        setVerifyEmail(data.email || email);
        setStep('otp');
        setCooldown(60);
        setInfoMessage(data.message || 'A 6-digit OTP has been sent to your email.');
      } else if (data?.user) {
        navigate(data.user.role === 'admin' ? '/admin/dashboard' : '/student/dashboard', {
          replace: true,
        });
      }
    } catch (err) {
      setError(err.message || 'Unable to create account');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setError('');
    setInfoMessage('');
    if (otpCode.trim().length !== 6) {
      setError('Please enter the 6-digit OTP sent to your email.');
      return;
    }
    setVerifying(true);
    try {
      const user = await verifyOtp({ email: verifyEmail, otpCode: otpCode.trim() });
      navigate(user.role === 'admin' ? '/admin/dashboard' : '/student/dashboard', {
        replace: true,
      });
    } catch (err) {
      setError(err.message || 'Invalid or expired OTP');
    } finally {
      setVerifying(false);
    }
  };

  const handleResendOtp = async () => {
    if (cooldown > 0 || resending || !verifyEmail) return;
    setError('');
    setInfoMessage('');
    setResending(true);
    try {
      const res = await resendOtp(verifyEmail);
      setCooldown(60);
      setInfoMessage(res.message || 'A fresh 6-digit OTP has been sent to your email.');
    } catch (err) {
      setError(err.message || 'Failed to resend OTP');
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-br from-slate-900 via-blue-950 to-cyan-950">
      <PublicNavbar />
      <div className="flex flex-1 items-center justify-center px-4 py-10">
        <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-2xl shadow-blue-950/40 border border-slate-100">
          <div className="mb-7 text-center">
            <img
              src="/spectrum-logo.jpg"
              alt="Spectrum Career Institute, Giridih"
              className="mx-auto mb-3 h-16 w-16 rounded-full object-cover shadow-lg ring-2 ring-cyan-500/30"
            />
            <h1 className="text-2xl font-bold text-slate-900">
              {step === 'otp' ? 'Verify Your Email' : 'Spectrum CBT'}
            </h1>
            <p className="mt-0.5 text-sm font-semibold text-blue-700">
              Spectrum Career Institute, Giridih
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {step === 'otp'
                ? 'One-time email verification for your student account'
                : 'AI-Powered JEE & NEET Test Portal'}
            </p>
          </div>

          {error && (
            <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}

          {infoMessage && (
            <div className="mb-5 rounded-xl border border-cyan-200 bg-cyan-50 px-4 py-3 text-xs font-medium text-cyan-900">
              {infoMessage}
            </div>
          )}

          {step === 'otp' ? (
            <form onSubmit={handleVerifyOtp} className="space-y-5">
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-center">
                <p className="text-xs text-slate-500">6-digit OTP sent to</p>
                <p className="mt-0.5 text-sm font-bold text-slate-900 break-all">{verifyEmail}</p>
              </div>

              <div>
                <label htmlFor="otpCode" className="mb-1.5 block text-sm font-medium text-slate-700">
                  Enter 6-Digit OTP
                </label>
                <div className="relative">
                  <ShieldCheck className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="otpCode"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="••••••"
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 py-3 pl-10 pr-4 text-center font-mono text-lg font-bold tracking-[0.4em] text-slate-900 outline-none transition focus:border-cyan-500 focus:bg-white focus:ring-2 focus:ring-cyan-500/20"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={verifying}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 py-2.5 text-sm font-semibold text-white shadow-md shadow-blue-600/25 transition hover:from-blue-700 hover:to-cyan-700 disabled:opacity-60"
              >
                {verifying ? 'Verifying...' : 'Verify & Create Account'}
                <ArrowRight className="h-4 w-4" />
              </button>

              <div className="flex items-center justify-between text-xs pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setStep('form');
                    setError('');
                    setInfoMessage('');
                  }}
                  className="font-medium text-slate-500 hover:text-slate-800"
                >
                  ← Change email
                </button>

                <button
                  type="button"
                  disabled={cooldown > 0 || resending}
                  onClick={handleResendOtp}
                  className="inline-flex items-center gap-1.5 font-semibold text-blue-600 hover:text-cyan-600 disabled:cursor-not-allowed disabled:text-slate-400"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${resending ? 'animate-spin' : ''}`} />
                  {cooldown > 0
                    ? `Resend OTP (${cooldown}s)`
                    : resending
                      ? 'Sending...'
                      : 'Resend OTP'}
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleSubmit} autoComplete="off" className="space-y-4">
              <div>
                <label htmlFor="name" className="mb-1.5 block text-sm font-medium text-slate-700">
                  Full Name
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="name"
                    type="text"
                    required
                    autoComplete="off"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Aarav Sharma"
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2.5 pl-10 pr-4 text-sm text-slate-900 outline-none transition focus:border-cyan-500 focus:bg-white focus:ring-2 focus:ring-cyan-500/20"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="email" className="mb-1.5 block text-sm font-medium text-slate-700">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="email"
                    type="email"
                    required
                    autoComplete="off"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2.5 pl-10 pr-4 text-sm text-slate-900 outline-none transition focus:border-cyan-500 focus:bg-white focus:ring-2 focus:ring-cyan-500/20"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="password"
                  className="mb-1.5 block text-sm font-medium text-slate-700"
                >
                  Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="password"
                    type="password"
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2.5 pl-10 pr-4 text-sm text-slate-900 outline-none transition focus:border-cyan-500 focus:bg-white focus:ring-2 focus:ring-cyan-500/20"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="targetExam"
                  className="mb-1.5 block text-sm font-medium text-slate-700"
                >
                  Target Exam
                </label>
                <div className="relative">
                  <Target className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <select
                    id="targetExam"
                    value={targetExam}
                    onChange={(e) => setTargetExam(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2.5 pl-10 pr-4 text-sm text-slate-900 outline-none transition focus:border-cyan-500 focus:bg-white focus:ring-2 focus:ring-cyan-500/20"
                  >
                    {EXAM_OPTIONS.map((exam) => (
                      <option key={exam.value} value={exam.value}>
                        {exam.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 py-2.5 text-sm font-semibold text-white shadow-md shadow-blue-600/25 transition hover:from-blue-700 hover:to-cyan-700 disabled:opacity-60"
              >
                {submitting ? 'Sending OTP...' : 'Create Account'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          )}

          <p className="mt-6 text-center text-sm text-slate-600">
            Already registered?{' '}
            <Link to="/login" className="font-semibold text-blue-600 hover:text-cyan-600">
              Sign in
            </Link>
          </p>

          <p className="mt-5 border-t border-slate-100 pt-4 text-center text-[11px] text-slate-400">
            © 2026 Spectrum Career Institute, Giridih. All rights reserved.
          </p>
        </div>
      </div>
    </div>
  );
}
