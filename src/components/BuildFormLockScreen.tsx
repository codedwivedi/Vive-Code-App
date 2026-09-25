import React, { useState } from 'react';
import { Lock, ShieldCheck, AlertCircle, Eye, EyeOff, ArrowLeft } from 'lucide-react';
import { PEPPY_PASSWORD } from './PasswordPromptModal';

interface BuildFormLockScreenProps {
  onUnlock: () => void;
  onGoBack: () => void;
  title?: string;
  description?: string;
}

export const BuildFormLockScreen: React.FC<BuildFormLockScreenProps> = ({
  onUnlock,
  onGoBack,
  title = 'Admin Controls are Locked',
  description = 'Creating, modifying form questions, or viewing raw submission tables is password protected. Enter the password to unlock.',
}) => {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (password === PEPPY_PASSWORD) {
      setError(null);
      onUnlock();
    } else {
      setError('Incorrect password. Please try again.');
    }
  };

  return (
    <div className="max-w-md mx-auto my-12 bg-white rounded-2xl border border-slate-200/90 shadow-sm p-8 text-center space-y-6">
      <div className="w-16 h-16 rounded-2xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center mx-auto shadow-2xs">
        <Lock className="w-8 h-8" />
      </div>

      <div className="space-y-1.5">
        <h2 className="text-xl font-bold text-slate-900 tracking-tight">
          {title}
        </h2>
        <p className="text-xs text-slate-500 max-w-xs mx-auto leading-relaxed">
          {description}
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4 text-left max-w-sm mx-auto">
        <div>
          <label className="text-xs font-semibold text-slate-700 block mb-1">
            Admin Password
          </label>
          <div className="relative">
            <input
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Enter password..."
              className={`w-full pl-3.5 pr-10 py-2.5 text-xs bg-slate-50 border rounded-xl font-mono focus:bg-white focus:outline-none transition-colors ${
                error
                  ? 'border-rose-400 focus:border-rose-500 focus:ring-1 focus:ring-rose-500'
                  : 'border-slate-300 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500'
              }`}
              autoFocus
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
              title={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
          {error && (
            <div className="flex items-center gap-1.5 text-xs text-rose-600 mt-1.5">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </div>

        <button
          type="submit"
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold shadow-xs transition-colors cursor-pointer"
        >
          <ShieldCheck className="w-4 h-4" />
          Unlock Form Builder
        </button>
      </form>

      <div className="pt-2 border-t border-slate-100 flex items-center justify-center">
        <button
          type="button"
          onClick={onGoBack}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Visual Charts
        </button>
      </div>
    </div>
  );
};
