import { ArrowUpRight, Globe, HeartHandshake, IdCard, Scale, Sparkles, Terminal } from 'lucide-react';
import { APP_VERSION } from '@/config';
import { desktop } from '@/desktop';
import { LogoMark } from '@/components/icons/LogoMark';
import { PageHeader } from '@/components/PageHeader';
import { CheckForUpdatesRow } from '@/shell/CheckForUpdatesRow';
import { settingsUi } from './settingsStyles';

/** Every link the About page offers; none of them is a `web.anxhify…` host. */
const LINKS = [
  { label: 'GitHub Releases', detail: 'Every ANXHIFY release', href: 'https://github.com/ANXHORA/anxhify-releases/releases', Icon: Sparkles },
  { label: 'Source Code', detail: 'github.com/ANXHORA/OPEN-ANXHIFY', href: 'https://github.com/ANXHORA/OPEN-ANXHIFY', Icon: Terminal },
  { label: 'Listen on the web', detail: 'open.anxhify.anxhora.shop', href: 'https://open.anxhify.anxhora.shop', Icon: Globe },
  { label: 'Download ANXHIFY', detail: 'anxhify.anxhora.shop', href: 'https://anxhify.anxhora.shop', Icon: HeartHandshake },
] as const;

const ID_LINK = { label: 'ANXHORA ID', detail: 'id.anxhora.shop', href: 'https://id.anxhora.shop', Icon: IdCard } as const;

/** An external link as the app's settings rows: a glyph, the name, what it is, a chevron. */
function AboutLink({ href, label, detail, Icon }: { href: string; label: string; detail: string; Icon: (p: { size?: number }) => React.ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={`${settingsUi.integrationPlain} hover:bg-quaternary`}
    >
      <span className="min-w-0">
        <span className="flex items-center gap-2 type-title-3">
          <Icon size={16} />
          <span className="truncate">{label}</span>
        </span>
        <span className="block truncate type-callout text-secondary">{detail}</span>
      </span>
      <span className={settingsUi.value}>
        <ArrowUpRight size={15} />
      </span>
    </a>
  );
}

/** Settings -> About: what ANXHIFY is, which build this is, and where it lives. */
export default function AboutPage() {
  return (
    <div className={settingsUi.centered}>
      <PageHeader title="About" back fallback="/settings" />
      <div className={settingsUi.body}>
        <section className={`${settingsUi.group} px-4 py-7`}>
          <div className="flex flex-col items-center gap-2 text-center">
            <span className="grid size-16 place-items-center rounded-[18px] bg-quaternary ring-1 ring-white/10">
              <LogoMark size={44} />
            </span>
            <p className="mt-1 type-header-emphasized tracking-[-0.01em]">ANXHIFY</p>
            <p className="type-body text-secondary">
              Version {APP_VERSION} · by ANXHORA
            </p>
            <p className="mt-1 max-w-[420px] type-body-tall text-secondary">
              Your music, the way you like to listen. YouTube Music with synced lyrics, downloads, AutoPlay and Jam — on the
              web, on desktop and on Android, with one ANXHORA ID.
            </p>
          </div>
        </section>

        {desktop?.updates && (
          <>
            <h2 className={settingsUi.sectionHeader}>Updates</h2>
            <section className={settingsUi.group}>
              <CheckForUpdatesRow />
            </section>
          </>
        )}

        <h2 className={settingsUi.sectionHeader}>Links</h2>
        <section className={settingsUi.group}>
          {LINKS.map((link) => (
            <AboutLink key={link.href} {...link} />
          ))}
        </section>

        <h2 className={settingsUi.sectionHeader}>Account</h2>
        <section className={settingsUi.group}>
          <AboutLink {...ID_LINK} />
        </section>

        <h2 className={settingsUi.sectionHeader}>License</h2>
        <section className={`${settingsUi.group} px-4 py-4`}>
          <p className="flex items-start gap-2.5 type-callout text-secondary">
            <Scale size={16} className="mt-0.5 flex-none" aria-hidden="true" />
            <span>
              ANXHIFY is free software, licensed under the{' '}
              <a
                href="https://www.gnu.org/licenses/gpl-3.0.html"
                target="_blank"
                rel="noopener noreferrer"
                className="text-key underline"
              >
                GNU General Public License v3.0 (GPL-3.0)
              </a>
              . You are free to use, study, share and improve it — and any version you pass on keeps those same freedoms.
            </span>
          </p>
        </section>
        <p className={settingsUi.footer}>ANXHIFY is not affiliated with YouTube or Google. YouTube Music is a trademark of Google LLC.</p>
      </div>
    </div>
  );
}
