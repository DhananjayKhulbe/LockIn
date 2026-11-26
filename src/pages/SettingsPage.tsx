import { useEffect, useRef, useState } from 'react';
import {
  Database,
  Download,
  HardDriveDownload,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import type { DateKey } from '../types';
import { Page, PageTitle, SectionLabel } from '../components/layout/Page';
import { Card, CardHeader } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { SelectField, TextField, Toggle } from '../components/ui/Field';
import { Sheet } from '../components/ui/Sheet';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { useToast } from '../components/ui/Toast';
import { ImportSheet } from '../components/settings/ImportSheet';
import { InstallGuide } from '../components/settings/InstallGuide';
import { useCategories, useSettings } from '../state/useData';
import {
  addCategory,
  clearHistory,
  deleteCategory,
  getStorageStats,
  rebuildAllActivity,
  resetEverything,
  updateCategory,
  updateSettings,
  type StorageStats,
} from '../db/repository';
import { downloadBackup, parseBackup, type ValidationReport } from '../db/backup';
import { formatBytes, requestPersistentStorage } from '../db/persist';
import { APP_VERSION } from '../lib/constants';
import { CURRENT_SCHEMA_VERSION } from '../db/database';
import { formatMediumDate, todayKey } from '../lib/dates';

const THRESHOLDS = [0.5, 0.6, 0.7, 0.8, 0.9, 1];

/** Settings, data management and the honest storage caveats. */
export function SettingsPage({ today }: { today: DateKey }) {
  const settings = useSettings();
  const categories = useCategories();
  const { toast } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);

  const [stats, setStats] = useState<StorageStats | undefined>();
  const [report, setReport] = useState<ValidationReport | null>(null);
  const [categorySheet, setCategorySheet] = useState(false);
  const [categoryName, setCategoryName] = useState('');
  const [categoryColor, setCategoryColor] = useState('#3FB950');
  const [confirm, setConfirm] = useState<'history' | 'reset' | { categoryId: string } | null>(null);

  const refreshStats = () => {
    void getStorageStats().then(setStats);
  };

  useEffect(refreshStats, []);

  const onPickFile = async (file: File) => {
    const text = await file.text();
    setReport(parseBackup(text));
  };

  if (!settings) {
    return (
      <Page>
        <div className="h-40 animate-pulse rounded-2xl bg-card" />
      </Page>
    );
  }

  return (
    <Page>
      <PageTitle title="Settings" />

      <SectionLabel>Streaks</SectionLabel>
      <Card>
        <div className="space-y-4 px-4 py-4">
          <SelectField
            label="A day counts when you complete"
            hint="of planned, non-optional tasks"
            value={String(settings.streakThreshold)}
            onChange={(event) =>
              void updateSettings({ streakThreshold: Number(event.target.value) })
            }
          >
            {THRESHOLDS.map((value) => (
              <option key={value} value={value}>
                {Math.round(value * 100)}%
              </option>
            ))}
          </SelectField>

          <div className="space-y-3 border-t border-line pt-4">
            <Toggle
              label="Count workouts"
              description="Include workout tasks in daily completion. Recovery days are always excused."
              checked={settings.includeWorkoutInScore}
              onChange={(value) => void updateSettings({ includeWorkoutInScore: value })}
            />
            <Toggle
              label="Count work"
              description="Include work tasks in daily completion."
              checked={settings.includeWorkInScore}
              onChange={(value) => void updateSettings({ includeWorkInScore: value })}
            />
          </div>

          <div className="border-t border-line pt-4">
            <SelectField
              label="Week starts on"
              value={String(settings.weekStartsOn)}
              onChange={(event) =>
                void updateSettings({ weekStartsOn: event.target.value === '1' ? 1 : 0 })
              }
            >
              <option value="0">Sunday</option>
              <option value="1">Monday</option>
            </SelectField>
          </div>

          <p className="rounded-xl border border-line bg-raised/50 px-3 py-2 text-[11px] leading-relaxed text-ink-muted">
            Food is never scored and never affects a streak. Rest, sick and planned-off days
            keep your streak alive, and days before{' '}
            {formatMediumDate(settings.trackingStartDate)} are not counted at all.
          </p>
        </div>
      </Card>

      <SectionLabel>Work categories</SectionLabel>
      <Card>
        <ul className="divide-y divide-line/60">
          {categories.map((category) => (
            <li key={category.id} className="flex items-center gap-3 px-4 py-2.5">
              <input
                type="color"
                aria-label={`Colour for ${category.name}`}
                value={category.color}
                onChange={(event) =>
                  void updateCategory(category.id, { color: event.target.value })
                }
                className="h-7 w-7 shrink-0 cursor-pointer rounded-lg border border-line bg-transparent p-0.5"
              />
              <input
                aria-label={`Name for ${category.name}`}
                value={category.name}
                onChange={(event) => void updateCategory(category.id, { name: event.target.value })}
                className="min-w-0 flex-1 border-none bg-transparent px-0 text-sm focus:ring-0"
              />
              <Button
                variant="ghost"
                size="sm"
                icon
                aria-label={`Delete ${category.name}`}
                onClick={() => setConfirm({ categoryId: category.id })}
              >
                <Trash2 size={14} />
              </Button>
            </li>
          ))}
        </ul>
        <div className="border-t border-line px-4 py-3">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setCategoryName('');
              setCategorySheet(true);
            }}
          >
            <Plus size={14} />
            Add category
          </Button>
        </div>
      </Card>

      <SectionLabel>Your data</SectionLabel>
      <Card>
        <CardHeader
          title="Backup and restore"
          subtitle={
            settings.lastBackupAt
              ? `Last export ${new Date(settings.lastBackupAt).toLocaleDateString()}`
              : 'You have not exported yet'
          }
        />
        <div className="space-y-2 border-t border-line px-4 py-4">
          <Button
            className="w-full justify-start"
            onClick={() =>
              void downloadBackup().then(() => {
                toast('Backup downloaded');
                refreshStats();
              })
            }
          >
            <Download size={15} />
            Export everything as JSON
          </Button>
          <Button className="w-full justify-start" onClick={() => fileRef.current?.click()}>
            <Upload size={15} />
            Import from a backup file
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file) void onPickFile(file);
            }}
          />
          <SelectField
            label="Remind me to back up"
            value={String(settings.backupReminderDays)}
            onChange={(event) =>
              void updateSettings({ backupReminderDays: Number(event.target.value) })
            }
          >
            <option value="7">Every week</option>
            <option value="14">Every 2 weeks</option>
            <option value="30">Every month</option>
            <option value="0">Never</option>
          </SelectField>
        </div>
      </Card>

      <Card className="mt-3">
        <CardHeader
          title="Where your data lives"
          subtitle="On this device only, in this browser"
          action={
            <Button variant="ghost" size="sm" icon aria-label="Refresh storage info" onClick={refreshStats}>
              <RefreshCw size={14} />
            </Button>
          }
        />
        <div className="space-y-3 border-t border-line px-4 py-4">
          <dl className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-xl border border-line bg-raised/50 px-3 py-2">
              <dt className="text-ink-muted">Days recorded</dt>
              <dd className="mt-0.5 tabular-nums text-ink">{stats?.days ?? '—'}</dd>
            </div>
            <div className="rounded-xl border border-line bg-raised/50 px-3 py-2">
              <dt className="text-ink-muted">Task records</dt>
              <dd className="mt-0.5 tabular-nums text-ink">{stats?.dayTasks ?? '—'}</dd>
            </div>
            <div className="rounded-xl border border-line bg-raised/50 px-3 py-2">
              <dt className="text-ink-muted">Space used</dt>
              <dd className="mt-0.5 tabular-nums text-ink">{formatBytes(stats?.usageBytes)}</dd>
            </div>
            <div className="rounded-xl border border-line bg-raised/50 px-3 py-2">
              <dt className="text-ink-muted">Eviction protection</dt>
              <dd className="mt-0.5 text-ink">{stats?.persisted ? 'On' : 'Not granted'}</dd>
            </div>
          </dl>

          {!stats?.persisted ? (
            <Button
              className="w-full justify-start"
              onClick={() =>
                void requestPersistentStorage().then((result) => {
                  refreshStats();
                  toast(
                    result === 'granted'
                      ? 'Persistent storage granted'
                      : result === 'denied'
                        ? 'The browser declined for now — it often grants this after the app is installed'
                        : 'This browser does not support the request',
                    result === 'granted' ? 'success' : 'info',
                  );
                })
              }
            >
              <ShieldCheck size={15} />
              Ask the browser to protect this data
            </Button>
          ) : null}

          <p className="rounded-xl border border-warn/30 bg-warn/10 px-3 py-2 text-[11px] leading-relaxed text-warn">
            Everything is stored locally with IndexedDB. It survives refreshes, restarts and app
            updates, and works fully offline — but it does <strong>not</strong> sync between
            devices, and clearing your browser&apos;s site data (or deleting the installed app on
            iOS) deletes it. Export a JSON backup now and then; that file is your real safety net.
          </p>
        </div>
      </Card>

      <SectionLabel>Install</SectionLabel>
      <InstallGuide />

      <SectionLabel>Maintenance</SectionLabel>
      <Card>
        <div className="space-y-2 px-4 py-4">
          <Button
            className="w-full justify-start"
            onClick={() =>
              void rebuildAllActivity().then((count) => {
                refreshStats();
                toast(`Recalculated ${count} days`);
              })
            }
          >
            <HardDriveDownload size={15} />
            Recalculate all statistics
          </Button>
          <Button
            variant="danger"
            className="w-full justify-start"
            onClick={() => setConfirm('history')}
          >
            <Database size={15} />
            Delete history, keep my routine
          </Button>
          <Button
            variant="danger"
            className="w-full justify-start"
            onClick={() => setConfirm('reset')}
          >
            <Trash2 size={15} />
            Erase everything and start over
          </Button>
        </div>
      </Card>

      <p className="mt-6 text-center text-[11px] text-ink-faint">
        LockIn {APP_VERSION} · database v{CURRENT_SCHEMA_VERSION} · today is{' '}
        {formatMediumDate(today === todayKey() ? today : todayKey())}
      </p>

      <ImportSheet
        report={report}
        onClose={() => {
          setReport(null);
          refreshStats();
        }}
      />

      <Sheet
        open={categorySheet}
        onClose={() => setCategorySheet(false)}
        title="Add work category"
        footer={
          <div className="flex gap-2">
            <Button className="flex-1" onClick={() => setCategorySheet(false)}>
              Cancel
            </Button>
            <Button
              className="flex-1"
              variant="primary"
              disabled={categoryName.trim().length === 0}
              onClick={() => {
                void addCategory(categoryName, categoryColor);
                setCategorySheet(false);
              }}
            >
              Add
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <TextField
            label="Name"
            value={categoryName}
            autoFocus
            placeholder="Olympiad prep"
            onChange={(event) => setCategoryName(event.target.value)}
          />
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-ink-muted">Colour</span>
            <input
              type="color"
              aria-label="Category colour"
              value={categoryColor}
              onChange={(event) => setCategoryColor(event.target.value)}
              className="h-10 w-20 cursor-pointer rounded-xl border border-line bg-transparent p-1"
            />
          </div>
        </div>
      </Sheet>

      <ConfirmDialog
        open={confirm === 'history'}
        title="Delete all history?"
        description="Every recorded day, completion and note will be deleted. Your weekly routine, categories and settings are kept."
        confirmLabel="Delete history"
        confirmPhrase="delete"
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          setConfirm(null);
          void clearHistory().then(() => {
            refreshStats();
            toast('History deleted');
          });
        }}
      />

      <ConfirmDialog
        open={confirm === 'reset'}
        title="Erase everything?"
        description="This deletes your history, routine, categories and settings, then restores the starter routine. Export a backup first if you might want this back."
        confirmLabel="Erase everything"
        confirmPhrase="erase"
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          setConfirm(null);
          void resetEverything().then(() => {
            refreshStats();
            toast('Everything reset');
          });
        }}
      />

      <ConfirmDialog
        open={typeof confirm === 'object' && confirm !== null}
        title="Delete category?"
        description="Tasks using this category keep their titles and simply lose the label."
        confirmLabel="Delete"
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          const target = confirm;
          setConfirm(null);
          if (typeof target === 'object' && target !== null) void deleteCategory(target.categoryId);
        }}
      />
    </Page>
  );
}
