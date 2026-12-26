// What a new web page offers before it has an address: the servers that run on this computer, and the addresses opened
// last. The address keeps the keyboard; what is written there narrows the list.
import { Fragment, type ReactNode, useEffect, useState } from "react";
import type { LocalServer, Visit } from "../../shared/bridge.ts";
import { useWords } from "../context.ts";
import { Icon } from "../parts/icons.tsx";
import { type Offers, offersOf } from "./web-offers.ts";

/** Asked for only while `on`, and again when the window comes back to the front: a server may have been started there. */
export function useOffers(on: boolean, written: string): Offers {
  const [visits, setVisits] = useState<Visit[]>([]);
  const [servers, setServers] = useState<LocalServer[]>([]);
  useEffect(() => {
    if (!on) return;
    let left = false;
    const look = () => {
      window.studio.lastPages().then(
        (all) => left || setVisits(all),
        () => {},
      );
      window.studio.localServers().then(
        (all) => left || setServers(all),
        () => {},
      );
    };
    look();
    addEventListener("focus", look);
    return () => {
      left = true;
      removeEventListener("focus", look);
    };
  }, [on]);
  return on ? offersOf(servers, visits, written) : [];
}

/** `at`: the row that Enter opens, counted through all groups; -1 for none. */
export function WebStart({
  offers,
  at,
  point,
  open,
}: {
  offers: Offers;
  at: number;
  point: (at: number) => void;
  open: (url: string) => void;
}): ReactNode {
  const { t } = useWords();
  let n = 0;
  return (
    <div id="offered" role="listbox" aria-label={t("网址")} className="offered scroll" onMouseLeave={() => point(-1)}>
      {offers.map(({ title, icon, rows }) => (
        <Fragment key={title}>
          <h6 role="presentation">{t(title)}</h6>
          {rows.map(({ url, name, about }) => {
            const i = n++;
            return (
              // biome-ignore lint/a11y/useKeyWithClickEvents: the address has the keys
              // biome-ignore lint/a11y/useFocusableInteractive: the address keeps the focus
              <div
                key={url}
                id={`offered${i}`}
                role="option"
                className="hit"
                aria-selected={i === at}
                title={url}
                onMouseMove={() => point(i)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => open(url)}
              >
                <Icon name={icon} />
                <span className="cut">{name}</span>
                {about && <small className="cut">{about}</small>}
              </div>
            );
          })}
        </Fragment>
      ))}
    </div>
  );
}
