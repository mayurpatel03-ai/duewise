import React, { useState } from 'react';
import { Icon } from '@/src/components/common/Icon';
import { ThemeToggle } from '@/src/components/common/ThemeToggle';
import { useAppState } from '@/src/context/AppStateContext';
import type { AppRoute } from '@/src/types';

interface AuthPageProps {
  onNavigate: (route: AppRoute) => void;
}

export function AuthPage({ onNavigate }: AuthPageProps) {
  const { updateProfile } = useAppState();
  const [isSignUp, setIsSignUp] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('maya.lin@stanford.edu');
  const [password, setPassword] = useState('duewise-demo-2026');
  const [showPw, setShowPw] = useState(false);
  const [emailError, setEmailError] = useState(false);
  const [pwError, setPwError] = useState(false);
  const [resetMessage, setResetMessage] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const validEmail = email.trim().includes('@');
    const validPw = password.length >= 8;
    setEmailError(!validEmail);
    setPwError(!validPw);
    if (!validEmail || !validPw) return;

    if (isSignUp && fullName.trim()) {
      updateProfile({
        fullName: fullName.trim(),
        email: email.trim(),
      });
    }
    onNavigate('dashboard');
  };

  return (
    <div className="min-h-screen flex flex-col justify-between gap-6 p-4 sm:p-8 bg-light-surface text-light-on-surface dark:bg-dark-surface dark:text-dark-on-surface">
      {/* Top Minimal Auth Header */}
      <header className="max-w-5xl w-full mx-auto flex items-center justify-between">
        <button
          type="button"
          onClick={() => onNavigate('landing')}
          className="inline-flex items-center gap-2.5 rounded dw-focus"
        >
          <span className="w-9 h-9 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary flex items-center justify-center">
            <Icon name="school" className="text-[20px]" />
          </span>
          <span className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
            DueWise
          </span>
        </button>

        <ThemeToggle />
      </header>

      {/* Centered Auth Card */}
      <main className="flex items-center justify-center">
        <div className="w-full max-w-md p-6 sm:p-8 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant dw-card flex flex-col gap-6">
          <div className="flex flex-col gap-1.5">
            <h1 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
              {isSignUp ? 'Create your student account' : 'Welcome back'}
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {isSignUp
                ? 'Organize your Fall 2026 courses and deadlines.'
                : 'Sign in to your Fall 2026 assignment planner.'}
            </p>
          </div>

          {/* Mode Switcher Tabs */}
          <div
            role="tablist"
            aria-label="Authentication mode"
            className="grid grid-cols-2 gap-1 p-1 rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant"
          >
            <button
              role="tab"
              type="button"
              aria-selected={!isSignUp}
              onClick={() => setIsSignUp(false)}
              className={
                !isSignUp
                  ? 'py-2 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface shadow-sm font-label text-label-lg transition-colors duration-150 dw-focus'
                  : 'py-2 rounded-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface font-label text-label-lg transition-colors duration-150 dw-focus'
              }
            >
              Sign in
            </button>
            <button
              role="tab"
              type="button"
              aria-selected={isSignUp}
              onClick={() => setIsSignUp(true)}
              className={
                isSignUp
                  ? 'py-2 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface shadow-sm font-label text-label-lg transition-colors duration-150 dw-focus'
                  : 'py-2 rounded-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface font-label text-label-lg transition-colors duration-150 dw-focus'
              }
            >
              Create account
            </button>
          </div>

          <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
            {isSignUp && (
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                  Full name
                </span>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Maya Lin"
                  className="w-full px-3.5 py-2.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant font-body text-body-md focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary dark:focus:ring-dark-primary focus:outline-none"
                />
              </label>
            )}

            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                University email
              </span>
              <div className="relative flex items-center">
                <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant absolute left-3 pointer-events-none">
                  <Icon name="mail" className="text-[18px]" />
                </span>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@university.edu"
                  inputMode="email"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant font-body text-body-md focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary dark:focus:ring-dark-primary focus:outline-none"
                />
              </div>
              {emailError && (
                <span role="alert" className="font-body text-body-sm text-light-error dark:text-dark-error">
                  Enter a valid university email address.
                </span>
              )}
            </label>

            <label className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                  Password
                </span>
                <button
                  type="button"
                  onClick={() => setResetMessage(true)}
                  className="font-label text-label-sm text-light-primary dark:text-dark-primary hover:underline"
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative flex items-center">
                <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant absolute left-3 pointer-events-none">
                  <Icon name="lock" className="text-[18px]" />
                </span>
                <input
                  type={showPw ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  className="w-full pl-10 pr-10 py-2.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface font-body text-body-md focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary dark:focus:ring-dark-primary focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPw((s) => !s)}
                  aria-label="Show password"
                  className="absolute right-3 text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
                >
                  <Icon name={showPw ? 'visibility_off' : 'visibility'} className="text-[18px]" />
                </button>
              </div>
              {pwError && (
                <span role="alert" className="font-body text-body-sm text-light-error dark:text-dark-error">
                  Password must be at least 8 characters.
                </span>
              )}
              {resetMessage && (
                <span className="font-body text-body-sm text-light-primary dark:text-dark-primary">
                  Password reset instructions sent to {email || 'your university email'}.
                </span>
              )}
            </label>

            <button
              type="submit"
              className="w-full mt-1 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90 transition-opacity duration-150 dw-focus"
            >
              {isSignUp ? 'Create DueWise account' : 'Sign in to DueWise'}
            </button>
          </form>

          <div className="relative flex items-center justify-center">
            <div className="border-t border-light-outline-variant dark:border-dark-outline-variant w-full" />
            <span className="px-3 bg-light-surface-container-lowest dark:bg-dark-surface-container font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0">
              or continue with
            </span>
            <div className="border-t border-light-outline-variant dark:border-dark-outline-variant w-full" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high font-label text-label-md transition-colors duration-150 dw-focus"
            >
              <Icon name="account_circle" className="text-[18px]" />
              <span>Google SSO</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-high font-label text-label-md transition-colors duration-150 dw-focus"
            >
              <Icon name="badge" className="text-[18px]" />
              <span>Campus ID</span>
            </button>
          </div>
        </div>
      </main>

      <footer className="max-w-5xl w-full mx-auto text-center">
        <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
          Protected by campus SSO &amp; encrypted session storage.
        </p>
      </footer>
    </div>
  );
}
