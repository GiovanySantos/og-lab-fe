import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

import { betaConfigPath, parseBetaConfig } from '../../lib/betaConfig';
import { BetaBanner } from './BetaBanner';
import { ReportDialog } from './ReportDialog';
import { type ReportServices, browserReportServices } from './reportServices';
import { isModal, tabHostOf } from './tabHost';
import { ReportTab } from './ReportTab';
import { type OutboxStorage, flushOutbox, keepInOutbox, outboxRetryMs, readOutbox } from './outbox';

function useTabHost(modal: (dialog: Element) => boolean): Element {
  const [host, setHost] = useState<Element>(() => tabHostOf(document, modal));
  useEffect(() => {
    const observer = new MutationObserver(() => {
      setHost(tabHostOf(document, modal));
    });
    observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['open'] });
    return () => {
      observer.disconnect();
    };
  }, [modal]);
  return host;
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
 * (docs/specs/beta.md). It shows until `/app-config/beta` says the beta is over.
 */
export function BetaReporter({ bannerHost, storage, services = browserReportServices, modal = isModal }: BetaReporterProps) {
  const [on, setOn] = useState(true);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(() => readOutbox(storage).length);
  const host = useTabHost(modal);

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
      {!open && createPortal(<ReportTab onOpen={show} pending={pending} />, host)}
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
