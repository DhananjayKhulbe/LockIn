import { Share, SquarePlus, Smartphone } from 'lucide-react';
import { Card, CardHeader } from '../ui/Card';

/**
 * iOS cannot prompt for installation, so the steps have to be written out. Android
 * usually shows its own prompt, but the manual path is listed for completeness.
 */
export function InstallGuide() {
  return (
    <Card>
      <CardHeader
        title="Add to your phone"
        subtitle="Installed, LockIn opens full screen and works offline"
      />
      <div className="space-y-4 border-t border-line px-4 py-4">
        <section>
          <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-ink-faint">
            <Smartphone size={13} /> iPhone or iPad
          </h3>
          <ol className="space-y-1.5 text-xs leading-relaxed text-ink-muted">
            <li>1. Open this page in Safari (not Chrome — iOS only installs from Safari).</li>
            <li className="flex items-start gap-1.5">
              <span>2. Tap the Share button</span>
              <Share size={13} className="mt-0.5 shrink-0" />
              <span>in the toolbar.</span>
            </li>
            <li className="flex items-start gap-1.5">
              <span>3. Scroll down and tap</span>
              <SquarePlus size={13} className="mt-0.5 shrink-0" />
              <span>Add to Home Screen.</span>
            </li>
            <li>4. Tap Add. LockIn now appears as an app icon.</li>
          </ol>
        </section>

        <section>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-faint">
            Android
          </h3>
          <ol className="space-y-1.5 text-xs leading-relaxed text-ink-muted">
            <li>1. Open this page in Chrome.</li>
            <li>2. Accept the install prompt, or open the ⋮ menu.</li>
            <li>3. Tap Install app (or Add to Home screen).</li>
          </ol>
        </section>

        <p className="rounded-xl border border-line bg-raised/50 px-3 py-2 text-[11px] leading-relaxed text-ink-muted">
          The installed app keeps its own copy of your data. If you install on a second device it
          starts empty — move your history across with Export and Import below.
        </p>
      </div>
    </Card>
  );
}
