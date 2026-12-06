import React, { useEffect, useRef, useState } from 'react';
import { Icon } from '@/src/components/common/Icon';
import { Modal } from '@/src/components/common/Modal';
import { AppShell } from '@/src/components/layout/AppShell';
import { SubjectManager } from '@/src/components/subjects/SubjectManager';
import { useAppState } from '@/src/context/AppStateContext';
import { useTheme } from '@/src/context/ThemeContext';
import { AVATAR_MAYA_LIN, AVATAR_PRESETS } from '@/src/data/sampleData';
import type { AppRoute, UserPreferences } from '@/src/types';

interface ProfileSettingsPageProps {
  onNavigate: (route: AppRoute) => void;
}

function getInitials(fullName: string): string {
  return (
    fullName
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('') || 'DW'
  );
}

function resizeAvatarFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) {
        reject(new Error('Could not read the selected image file.'));
        return;
      }

      const img = new Image();
      img.onerror = () => resolve(dataUrl);
      img.onload = () => {
        try {
          const targetSize = 256;
          const canvas = document.createElement('canvas');
          canvas.width = targetSize;
          canvas.height = targetSize;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(dataUrl);
            return;
          }

          const minSide = Math.min(img.width, img.height);
          const sx = (img.width - minSide) / 2;
          const sy = (img.height - minSide) / 2;
          ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, targetSize, targetSize);
          resolve(canvas.toDataURL('image/jpeg', 0.85));
        } catch {
          resolve(dataUrl);
        }
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export function ProfileSettingsPage({ onNavigate }: ProfileSettingsPageProps) {
  const { profile, courses, preferences, updateProfile, updatePreferences, resetWorkspace } =
    useAppState();
  const { isDark, setTheme } = useTheme();

  const [imgError, setImgError] = useState(false);
  const [editingProfile, setEditingProfile] = useState(false);
  const [avatarPickerOpen, setAvatarPickerOpen] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [avatarSavedNotice, setAvatarSavedNotice] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [fullName, setFullName] = useState(profile.fullName);
  const [email, setEmail] = useState(profile.email);
  const [major, setMajor] = useState(profile.major);

  const [weeklyTargetHours, setWeeklyTargetHours] = useState(String(preferences.weeklyTargetHours));
  const [defaultReminder, setDefaultReminder] = useState<UserPreferences['defaultReminder']>(
    preferences.defaultReminder
  );
  const [dailyMorningDigest, setDailyMorningDigest] = useState(preferences.dailyMorningDigest);
  const [savedNotice, setSavedNotice] = useState(false);

  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetSuccessNotice, setResetSuccessNotice] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [profile.avatarUrl]);

  useEffect(() => {
    setFullName(profile.fullName);
    setEmail(profile.email);
    setMajor(profile.major);
  }, [profile.fullName, profile.email, profile.major]);

  const showAvatarUpdatedFeedback = () => {
    setAvatarError(null);
    setAvatarSavedNotice(true);
    window.setTimeout(() => setAvatarSavedNotice(false), 2000);
  };

  const handleSelectAvatar = (url: string) => {
    updateProfile({ avatarUrl: url });
    showAvatarUpdatedFeedback();
  };

  const handleRandomAvatar = () => {
    const candidates = AVATAR_PRESETS.filter((preset) => preset.url !== profile.avatarUrl);
    const pool = candidates.length > 0 ? candidates : AVATAR_PRESETS;
    const picked = pool[Math.floor(Math.random() * pool.length)];
    if (picked) {
      updateProfile({ avatarUrl: picked.url });
      showAvatarUpdatedFeedback();
    }
  };

  const handleUploadAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setAvatarError('Please choose a valid image file (PNG, JPG, or WebP).');
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setAvatarError('Image must be smaller than 10 MB.');
      return;
    }

    try {
      const processedDataUrl = await resizeAvatarFile(file);
      updateProfile({ avatarUrl: processedDataUrl });
      showAvatarUpdatedFeedback();
    } catch (err) {
      setAvatarError(err instanceof Error ? err.message : 'Unable to process image.');
    }
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !email.trim()) return;
    updateProfile({
      fullName: fullName.trim(),
      email: email.trim(),
      major: major.trim() || profile.major,
    });
    setEditingProfile(false);
  };

  const handleSavePreferences = (e: React.FormEvent) => {
    e.preventDefault();
    updatePreferences({
      weeklyTargetHours: Math.max(1, Number(weeklyTargetHours) || 20),
      defaultReminder,
      dailyMorningDigest,
    });
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2200);
  };

  const handleConfirmReset = () => {
    resetWorkspace();
    setResetModalOpen(false);
    setResetSuccessNotice(true);
    window.setTimeout(() => setResetSuccessNotice(false), 3000);
  };

  const initials = getInitials(profile.fullName);

  return (
    <AppShell
      title="Profile & Settings"
      currentRoute="settings"
      onNavigate={onNavigate}
      showNewAssignmentButton={false}
      showNotificationsButton={false}
    >
      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8 flex flex-col gap-6">
        {/* Student Profile Card */}
        <section className="p-6 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant shadow-sm flex flex-col gap-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              <button
                type="button"
                onClick={() => setAvatarPickerOpen((prev) => !prev)}
                aria-label="Change profile photo"
                aria-expanded={avatarPickerOpen}
                className="relative group w-16 h-16 rounded-full shrink-0 dw-focus"
              >
                {!imgError ? (
                  <img
                    src={profile.avatarUrl}
                    alt={profile.fullName}
                    referrerPolicy="no-referrer"
                    onError={() => setImgError(true)}
                    className="w-16 h-16 rounded-full object-cover border border-light-outline-variant dark:border-dark-outline-variant"
                  />
                ) : (
                  <span className="w-16 h-16 rounded-full bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary flex items-center justify-center font-headline text-headline-md">
                    {initials}
                  </span>
                )}
                <span className="absolute inset-0 rounded-full bg-light-inverse-surface/50 text-light-inverse-on-surface flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-150">
                  <Icon name="photo_camera" className="text-[20px]" />
                </span>
              </button>

              <div className="flex flex-col gap-0.5 min-w-0">
                <h1 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                  {profile.fullName}
                </h1>
                <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                  {profile.email}
                </p>
                <span className="font-mono text-mono-sm text-light-primary dark:text-dark-primary">
                  {profile.major} • {profile.classYear}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
              <span className="px-3 py-1 rounded-full bg-light-surface-variant dark:bg-dark-surface-variant font-label text-label-md text-light-primary dark:text-dark-primary whitespace-nowrap">
                {profile.term}
              </span>
              <button
                type="button"
                onClick={() => setAvatarPickerOpen((prev) => !prev)}
                aria-expanded={avatarPickerOpen}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface font-label text-label-md hover:border-light-primary dark:hover:border-dark-primary transition-colors duration-150 dw-focus"
              >
                <Icon name="photo_camera" className="text-[16px]" />
                <span>{avatarPickerOpen ? 'Hide photo' : 'Change photo'}</span>
              </button>
              <button
                type="button"
                onClick={() => setEditingProfile((prev) => !prev)}
                aria-label="Edit profile"
                className="p-2 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface dw-focus"
              >
                <Icon name={editingProfile ? 'close' : 'edit'} className="text-[18px]" />
              </button>
            </div>
          </div>

          {avatarPickerOpen && (
            <div className="pt-4 border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                    Profile photo
                  </h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Pick a curated avatar, roll a random one, or upload your own photo.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleRandomAvatar}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface font-label text-label-md hover:border-light-primary dark:hover:border-dark-primary transition-colors duration-150 dw-focus"
                  >
                    <Icon name="shuffle" className="text-[16px]" />
                    <span>Random avatar</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-md hover:opacity-90 transition-opacity duration-150 dw-focus"
                  >
                    <Icon name="upload" className="text-[16px]" />
                    <span>Upload photo</span>
                  </button>

                  {profile.avatarUrl !== AVATAR_MAYA_LIN && (
                    <button
                      type="button"
                      onClick={() => handleSelectAvatar(AVATAR_MAYA_LIN)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface font-label text-label-md dw-focus"
                    >
                      <span>Reset default</span>
                    </button>
                  )}

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleUploadAvatar}
                    className="hidden"
                    aria-label="Upload custom profile photo"
                  />
                </div>
              </div>

              <div className="grid grid-cols-5 sm:flex sm:flex-wrap items-center gap-3">
                {AVATAR_PRESETS.map((preset) => {
                  const isSelected = profile.avatarUrl === preset.url;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleSelectAvatar(preset.url)}
                      aria-label={`Select ${preset.label} avatar`}
                      aria-pressed={isSelected}
                      className="group flex flex-col items-center gap-1.5 rounded dw-focus"
                    >
                      <span
                        className={`relative w-12 h-12 sm:w-14 sm:h-14 rounded-full overflow-hidden border-2 transition-all duration-150 ${
                          isSelected
                            ? 'border-light-primary dark:border-dark-primary ring-2 ring-light-primary/30 dark:ring-dark-primary/30'
                            : 'border-light-outline-variant dark:border-dark-outline-variant group-hover:border-light-primary/60 dark:group-hover:border-dark-primary/60'
                        }`}
                      >
                        <img
                          src={preset.url}
                          alt={preset.label}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                        {isSelected && (
                          <span className="absolute bottom-0 right-0 w-4 h-4 rounded-full bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary flex items-center justify-center">
                            <Icon name="check" className="text-[12px]" />
                          </span>
                        )}
                      </span>
                      <span
                        className={`font-label text-label-sm whitespace-nowrap hidden sm:inline ${
                          isSelected
                            ? 'text-light-primary dark:text-dark-primary'
                            : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                        }`}
                      >
                        {preset.label}
                      </span>
                    </button>
                  );
                })}
              </div>

              {avatarError && (
                <p className="font-label text-label-sm text-light-error dark:text-dark-error">
                  {avatarError}
                </p>
              )}
              {avatarSavedNotice && !avatarError && (
                <p className="font-label text-label-sm text-success">
                  Profile photo updated
                </p>
              )}
            </div>
          )}

          {editingProfile && (
            <form
              onSubmit={handleSaveProfile}
              className="pt-4 border-t border-light-outline-variant dark:border-dark-outline-variant grid grid-cols-1 sm:grid-cols-3 gap-4"
            >
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md">Full name</span>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                  className="px-3.5 py-2 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low font-body text-body-md focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md">University email</span>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="px-3.5 py-2 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low font-body text-body-md focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md">Major</span>
                <input
                  type="text"
                  value={major}
                  onChange={(e) => setMajor(e.target.value)}
                  className="px-3.5 py-2 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low font-body text-body-md focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
                />
              </label>
              <div className="sm:col-span-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingProfile(false)}
                  className="px-4 py-2 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md dw-focus"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-md hover:opacity-90 dw-focus"
                >
                  Save profile
                </button>
              </div>
            </form>
          )}
        </section>

        {/* Appearance & Theme Toggle */}
        <section className="p-6 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant shadow-sm flex flex-col gap-4">
          <h2 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
            Appearance
          </h2>
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                Color theme
              </p>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Switch between Warm Ivory (Light) and Deep Forest Charcoal (Dark).
              </p>
            </div>

            <div className="inline-flex items-center gap-1 p-1 rounded bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant shrink-0">
              <button
                type="button"
                onClick={() => setTheme('light')}
                className={
                  !isDark
                    ? 'px-3 py-1.5 rounded-sm bg-light-primary text-light-on-primary font-label text-label-md dw-focus'
                    : 'px-3 py-1.5 rounded-sm text-dark-on-surface-variant font-label text-label-md dw-focus'
                }
              >
                Light
              </button>
              <button
                type="button"
                onClick={() => setTheme('dark')}
                className={
                  isDark
                    ? 'px-3 py-1.5 rounded-sm bg-dark-primary text-dark-on-primary font-label text-label-md dw-focus'
                    : 'px-3 py-1.5 rounded-sm text-light-on-surface-variant font-label text-label-md dw-focus'
                }
              >
                Dark
              </button>
            </div>
          </div>
        </section>

        {/* Subjects & Courses */}
        <section className="p-6 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant shadow-sm flex flex-col gap-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
                Subjects &amp; courses
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Add new courses or remove subjects from your Fall 2026 schedule.
              </p>
            </div>
            <span className="font-mono text-mono-sm text-light-primary dark:text-dark-primary tabular-nums">
              {courses.length} {courses.length === 1 ? 'subject' : 'subjects'}
            </span>
          </div>

          <SubjectManager />
        </section>

        {/* Notification & Academic Preferences */}
        <form
          onSubmit={handleSavePreferences}
          className="p-6 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant shadow-sm flex flex-col gap-5"
        >
          <h2 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
            Academic &amp; reminder preferences
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-md">Weekly study target (hours)</span>
              <input
                type="number"
                min={1}
                max={80}
                value={weeklyTargetHours}
                onChange={(e) => setWeeklyTargetHours(e.target.value)}
                className="px-3.5 py-2.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low font-mono text-mono-md tabular-nums focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-md">Default deadline reminder</span>
              <select
                value={defaultReminder}
                onChange={(e) =>
                  setDefaultReminder(e.target.value as UserPreferences['defaultReminder'])
                }
                className="px-3.5 py-2.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low font-body text-body-md focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
              >
                <option value="24h">24 hours before due</option>
                <option value="48h">48 hours before due</option>
                <option value="12h">12 hours before due</option>
              </select>
            </label>
          </div>

          <label className="flex items-center justify-between gap-4 pt-2 cursor-pointer">
            <div>
              <p className="font-label text-label-md">Daily morning digest</p>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Receive an 8:00 AM summary of today’s priority tasks.
              </p>
            </div>
            <input
              type="checkbox"
              checked={dailyMorningDigest}
              onChange={(e) => setDailyMorningDigest(e.target.checked)}
              className="w-5 h-5 rounded accent-light-primary dark:accent-dark-primary"
            />
          </label>

          <div className="pt-4 border-t border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-end gap-3">
            {savedNotice && (
              <span className="font-label text-label-md text-success">Preferences saved</span>
            )}
            <button
              type="submit"
              className="px-5 py-2.5 rounded bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-lg hover:opacity-90 transition-opacity duration-150 dw-focus"
            >
              Save preferences
            </button>
          </div>
        </form>

        {/* Danger Zone */}
        <section className="p-6 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-error dark:border-dark-error flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-headline text-headline-sm text-light-error dark:text-dark-error">
              Reset semester workspace
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Archive all completed Fall 2026 assignments and clear study history.
            </p>
            {resetSuccessNotice && (
              <p className="font-label text-label-sm text-success mt-1">
                Completed assignments archived and study blocks cleared.
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => setResetModalOpen(true)}
            className="px-4 py-2 rounded bg-light-error text-light-on-error dark:bg-dark-error dark:text-dark-on-error font-label text-label-md shrink-0 hover:opacity-90 dw-focus"
          >
            Reset workspace
          </button>
        </section>
      </main>

      <Modal
        isOpen={resetModalOpen}
        title="Reset Fall 2026 workspace?"
        description="This archives your completed assignments and cannot be undone."
        confirmLabel="Confirm reset"
        onCancel={() => setResetModalOpen(false)}
        onConfirm={handleConfirmReset}
      />
    </AppShell>
  );
}
