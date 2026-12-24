import { useState } from 'react';
import { motion } from 'motion/react';
import ThemeToggle from '../../components/ui/ThemeToggle.jsx';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Briefcase, Eye, EyeOff, Loader2, UserPlus, CalendarCheck, Handshake, ShieldCheck, ArrowRight } from 'lucide-react';
import { useAuth } from '../../app/AuthContext.jsx';
import { apiErrorMessage } from '../../services/api.js';
import { FieldError } from '../../components/ui/ui.jsx';

const loginSchema = z.object({
  email: z.string().trim().min(1, 'Email is required').max(254),
  password: z.string().min(1, 'Password is required'),
});

export default function LoginPage() {
  const { user, isLoading, login } = useAuth();
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState('');
  const navigate = useNavigate();
  const location = useLocation();
  const expired = new URLSearchParams(location.search).get('reason') === 'expired';

  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(loginSchema),
  });

  if (!isLoading && user) return <Navigate to="/dashboard" replace />;

  async function onSubmit(values) {
    setServerError('');
    try {
      await login(values.email, values.password);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      // Server deliberately returns one generic message for bad credentials.
      setServerError(apiErrorMessage(err, 'Invalid email or password.'));
    }
  }

  return (
    <main className="ld-login-shell">
      <section className="ld-login-hero" aria-label="About LeadDesk">
        <div className="ld-login-hero-inner">
          <div className="flex items-center gap-3">
            <span className="ld-brand-mark"><Briefcase className="h-6 w-6" aria-hidden /></span>
            <div><p className="text-lg font-semibold text-white">LeadDesk CRM</p><p className="text-xs text-blue-100">Sales & customer workspace</p></div>
          </div>
          <div className="ld-login-hero-copy">
            <p className="ld-eyebrow">Built for small sales teams</p>
            <h2>Good conversations.<br />Better customer relationships.</h2>
            <p>Stay organized from the first inquiry to the final sale. One place for follow-ups, quotations and customer records.</p>
            <div className="ld-login-flow" aria-label="CRM workflow">
              {[
                { icon: UserPlus, label: 'New inquiry', note: 'Save a prospect' },
                { icon: CalendarCheck, label: 'Follow up', note: 'Stay in touch' },
                { icon: Handshake, label: 'Convert', note: 'Confirm the sale' },
              ].map((step, i) => (
                <div className="ld-login-flow-item" key={step.label}>
                  <step.icon className="h-5 w-5 text-blue-100" aria-hidden />
                  <div><p className="text-sm font-semibold text-white">{step.label}</p><p className="text-xs text-blue-100">{step.note}</p></div>
                  {i < 2 ? <ArrowRight className="h-4 w-4 text-blue-200 ld-flow-arrow" aria-hidden /> : null}
                </div>
              ))}
            </div>
          </div>
          <p className="flex items-center gap-2 text-xs text-blue-100"><ShieldCheck className="h-4 w-4" aria-hidden /> Role-based access for your team</p>
        </div>
      </section>
      <div className="ld-login-form-area">
        <div className="ld-login-top"><div className="ld-login-mobile-brand"><Briefcase className="h-5 w-5 text-primary" aria-hidden /> LeadDesk CRM</div><ThemeToggle /></div>
        <motion.div className="ld-login-form" initial={{ opacity: 0.8, y: 8 }} animate={{ opacity: 1, y: 0 }}>
          <div className="mb-5">
            <p className="ld-eyebrow text-primary">Your secure workspace</p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight text-ink">Welcome back</h1>
            <p className="mt-2 text-sm text-muted">Sign in to manage your customer relationships.</p>
          </div>
        <section className="ld-login-card" aria-label="Sign in">
          <h2 className="text-lg font-semibold text-ink">Sign in to your workspace</h2>
          <p className="mt-1 text-sm text-muted">Use the account created for you by your administrator.</p>

          {expired ? (
            <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800" role="status">
              Your session has expired. Please sign in again.
            </p>
          ) : null}
          {serverError ? (
            <p className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
              {serverError}
            </p>
          ) : null}

          <form className="mt-5 space-y-4" onSubmit={handleSubmit(onSubmit)} noValidate>
            <div>
              <label htmlFor="email" className="label">Email *</label>
              <input
                id="email"
                type="email"
                autoComplete="username"
                className="input"
                placeholder="you@company.example.test"
                aria-invalid={Boolean(errors.email)}
                {...register('email')}
              />
              <FieldError>{errors.email?.message}</FieldError>
            </div>
            <div>
              <label htmlFor="password" className="label">Password *</label>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  className="input pr-11"
                  aria-invalid={Boolean(errors.password)}
                  {...register('password')}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-muted hover:bg-slate-100"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
                </button>
              </div>
              <FieldError>{errors.password?.message}</FieldError>
            </div>
            <button type="submit" className="btn-primary w-full" disabled={isSubmitting}>
              {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
              {isSubmitting ? 'Signing in…' : 'Sign in'}
            </button>
          </form>
        </section>
        <p className="mt-4 text-center text-xs text-muted">
          Accounts are created by an administrator. There is no public sign-up.
        </p>
        </motion.div>
      </div>
    </main>
  );
}
