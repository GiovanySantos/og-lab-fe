import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

import { betaConfigPath, parseBetaConfig } from '../../lib/betaConfig';
import { BetaBanner } from './BetaBanner';
import { ReportDialog } from './ReportDialog';
import { type ReportServices, browserReportServices } from './reportServices';
import { BetaPill } from './BetaPill';
import { betaSlotsOf, isModal, tabHostOf } from './tabHost';
import { ReportTab } from './ReportTab';
import { type OutboxStorage, flushOutbox, keepInOutbox, outboxRetryMs, readOutbox } from './outbox';

interface Hosts {
  /** Where the side tab goes: the topmost modal dialog, or the body. */
  readonly tab: Element;
  /** The app's places for the phone's «BETA» button. */
  readonly slots: readonly Element[];
}

function hostsOf(modal: (dialog: Element) => boolean): Hosts {
  const tab = tabHostOf(document, modal);
  return { tab, slots: betaSlotsOf(document, tab) };
}

function sameHosts(a: Hosts, b: Hosts): boolean {
  return a.tab === b.tab && a.slots.length === b.slots.length && a.slots.every((slot, index) => slot === b.slots[index]);
}

function useHosts(modal: (dialog: Element) => boolean): Hosts {
  const [hosts, setHosts] = useState<Hosts>(() => hostsOf(modal));
  useEffect(() => {
    const observer = new MutationObserver(() => {
      const next = hostsOf(modal);
      setHosts((previous) => (sameHosts(previous, next) ? previous : next));
    });
    observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['open'] });
    return () => {
      observer.disconnect();
    };
  }, [modal]);
  return hosts;
}

interface BetaReporterProps {
  /** Where the strip goes: `#beta-banner`, before the app's root, in the page's flow. */
  readonly bannerHost: Element;
  readonly storage: OutboxStorage | null;
  readonly services?: ReportServices;
  /** Which open dialog makes the page inert; `:modal` (jsdom cannot tell). */
  readonly modal?: (dialog: Element) => boolean;
}

/**
 * The closed beta's own React root, outside the app's (`#beta`), with no router, no query client
 * and no session context: when the app's tree fails, the strip, the tab and the report still work
 * (docs/specs/beta.md). It shows until `/app-config/beta` says the beta is over. On a phone the
 * strip and the side tab give way to the «BETA» button that the app's bars hold (owner,
 * 2026-12-28), wherever the app has one.
 */
export function BetaReporter({ bannerHost, storage, services = browserReportServices, modal = isModal }: BetaReporterProps) {
  const [on, setOn] = useState(true);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(() => readOutbox(storage).length);
  const { tab: host, slots } = useHosts(modal);

  const flush = useCallback(() => {
    void flushOutbox(storage, (body, token) => services.deliver(body, token), services.token).then(setPending);
  }, [storage, services]);

  useEffect(() => {
    let live = true;
    fetch(betaConfigPath, { cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : null))
      .then(
        (data: unknown) => {
          if (live) {
            setOn(parseBetaConfig(data));
          }
        },
        () => undefined,
      );
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    flush();
    window.addEventListener('online', flush);
    return () => {
      window.removeEventListener('online', flush);
    };
  }, [flush]);

  useEffect(() => {
    if (pending === 0) {
      return undefined;
    }
    const timer = window.setInterval(flush, outboxRetryMs);
    return () => {
      window.clearInterval(timer);
    };
  }, [pending, flush]);

  if (!on) {
    return null;
  }
  const show = () => {
    setOpen(true);
  };
  return (
    <>
      {createPortal(<BetaBanner onReport={show} />, bannerHost)}
      {/* On a phone the «BETA» buttons in the app's bars stand in for the tab (owner, 2026-12-28). */}
      {!open && createPortal(<ReportTab onOpen={show} pending={pending} phoneHidden={slots.length > 0} />, host)}
      {!open && slots.map((slot, index) => createPortal(<BetaPill onOpen={show} pending={pending} />, slot, String(index)))}
      {open && (
        <ReportDialog
          services={{ ...services, keep: (body) => keepInOutbox(storage, body) }}
          onClose={() => {
            setOpen(false);
          }}
          onQueued={() => {
            setPending(readOutbox(storage).length);
          }}
        />
      )}
    </>
  );
}
