import { useEffect, useState } from 'react';
import { ensureSeeded, updateSettings } from './db/repository';
import { requestPersistentStorage } from './db/persist';
import { downloadBackup, needsBackupReminder } from './db/backup';
import { RouterProvider, useRouter } from './state/router';
import { ToastProvider, useToast } from './components/ui/Toast';
import { useToday } from './state/useToday';
import { useSettings } from './state/useData';
import { useServiceWorker } from './pwa/useServiceWorker';
import { BottomNav } from './components/layout/BottomNav';
import { BackupReminder, UpdateBanner } from './components/layout/Banners';
import { TodayPage } from './pages/TodayPage';
import { RoutinePage } from './pages/RoutinePage';
import { ActivityPage } from './pages/ActivityPage';
import { SettingsPage } from './pages/SettingsPage';

function Routes() {
  const { route } = useRouter();
  const today = useToday();

  switch (route.name) {
    case 'routine':
      return <RoutinePage today={today} />;
    case 'activity':
      return <ActivityPage today={today} />;
    case 'settings':
      return <SettingsPage today={today} />;
    case 'today':
    default:
      return <TodayPage today={today} />;
  }
}

function Shell() {
  const settings = useSettings();
  const { toast } = useToast();
  const { needRefresh, applyUpdate, dismissUpdate } = useServiceWorker();
  const [reminderHidden, setReminderHidden] = useState(false);

  const showReminder =
    !reminderHidden && settings !== undefined && needsBackupReminder(settings);

  return (
    <>
      {needRefresh ? <UpdateBanner onReload={applyUpdate} onDismiss={dismissUpdate} /> : null}
      {showReminder ? (
        <div className="mx-auto w-full max-w-2xl px-4 px-safe" style={{ paddingTop: 'calc(var(--safe-top) + 0.75rem)' }}>
          <BackupReminder
            onExport={() => {
              setReminderHidden(true);
              void downloadBackup().then(() => toast('Backup downloaded'));
            }}
            onDismiss={() => {
              setReminderHidden(true);
              void updateSettings({ backupReminderDismissedAt: Date.now() });
            }}
          />
        </div>
      ) : null}
      <Routes />
      <BottomNav />
    </>
  );
}

export function App() {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const boot = async () => {
      try {
        await ensureSeeded();
        // Fire and forget: the result only affects eviction risk, not correctness.
        void requestPersistentStorage();
        if (!cancelled) setReady(true);
      } catch (cause) {
        if (!cancelled) {
          setError(
            cause instanceof Error
              ? cause.message
              : 'Could not open the local database. Private browsing can block storage.',
          );
        }
      }
    };
    void boot();
    return () => {
      cancelled = true;
    };
  }, []);

  if (error) {
    return (
      <div className="flex min-h-full items-center justify-center p-6">
        <div className="card max-w-sm p-5 text-center">
          <h1 className="text-base font-semibold">LockIn could not start</h1>
          <p className="mt-2 text-sm leading-relaxed text-ink-muted">{error}</p>
          <p className="mt-3 text-xs leading-relaxed text-ink-faint">
            LockIn needs IndexedDB to store your routine. Private or incognito windows and some
            in-app browsers block it.
          </p>
        </div>
      </div>
    );
  }

  if (!ready) {
    return (
      <div className="flex min-h-full items-center justify-center">
        <div className="h-8 w-8 animate-pulse rounded-xl bg-card" />
      </div>
    );
  }

  return (
    <RouterProvider>
      <ToastProvider>
        <Shell />
      </ToastProvider>
    </RouterProvider>
  );
}
