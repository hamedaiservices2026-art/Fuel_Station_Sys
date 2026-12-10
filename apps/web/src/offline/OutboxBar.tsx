import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { outboxOf, useBackend, useOnline, useOutboxItems } from "../app/backend-context";
import { useT } from "../app/i18n";

/**
 * What the phone still has to send (ADR 0013): a pill with the count, the steps the gateway
 * refused when they arrived (each with its reason, to redo and dismiss), and in the demo a switch
 * that pretends the signal is gone.
 */
export function OutboxBar() {
  const t = useT();
  const backend = useBackend();
  const client = useQueryClient();
  const online = useOnline();
  const items = useOutboxItems();
  const [open, setOpen] = useState(false);
  const [, rerender] = useState(0);
  const outbox = outboxOf(backend);
  const waiting = items.filter((i) => !i.refusal);
  const refused = items.filter((i) => i.refusal);
  const demo = backend.demoNetwork;
  const signal = online && (demo?.online ?? true);
  const flush = async () => {
    await outbox.flush().catch(() => {});
    await client.invalidateQueries();
  };

  return (
    <div className="outbox" data-testid="outbox">
      {!signal && <span className="pill bad">{t("noSignal")}</span>}
      {waiting.length > 0 && (
        <button className="pill warn" onClick={() => setOpen(!open)}>
          {t("waitingToSend")}: <span className="num">{waiting.length}</span>
        </button>
      )}
      {refused.length > 0 && (
        <button className="pill bad" onClick={() => setOpen(!open)}>
          {t("refusedOnSend")}: <span className="num">{refused.length}</span>
        </button>
      )}
      {demo && (
        <label className="sm mut">
          <input
            type="checkbox"
            checked={!demo.online}
            onChange={async (e) => {
              demo.online = !e.target.checked;
              rerender((n) => n + 1);
              if (demo.online) await flush();
            }}
          />{" "}
          {t("simulateNoSignal")}
        </label>
      )}
      {open && items.length > 0 && (
        <div className="outbox-list card">
          {items.map((i) => (
            <div key={i.envelope.commandId} className="row">
              <span>
                {t(i.envelope.type)}{" "}
                <span className="mut sm">{new Date(i.envelope.issuedAt).toLocaleTimeString()}</span>
              </span>
              {i.refusal ? (
                <span>
                  <span className="neg">
                    {t(i.refusal.code) === i.refusal.code ? i.refusal.message : t(i.refusal.code)}
                  </span>{" "}
                  <button
                    className="btn sm gh"
                    onClick={() => void outbox.dismiss(i.envelope.commandId).then(flush)}
                  >
                    {t("dismiss")}
                  </button>
                </span>
              ) : (
                <span className="pill warn">{t("waiting")}</span>
              )}
            </div>
          ))}
          {waiting.length > 0 && (
            <button className="btn sm acc" onClick={() => void flush()}>
              {t("sendNow")}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
