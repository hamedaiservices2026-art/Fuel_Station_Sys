import { useState } from "react";
import { useCommand } from "../../app/backend-context";
import { useT } from "../../app/i18n";
import { RefusalNote } from "../../app/ui";

/** A random URL-safe token, made on the dispatcher's device; the server keeps only its hash. */
export function newJobLinkToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export function jobLinkUrl(token: string): string {
  return `${location.origin}${location.pathname}#/j/${token}`;
}

/** The dispatcher sends a Driver a link for one job (ADR 0005); a new link replaces the old one. */
export function JobLinkIssuer({ requestId }: { requestId: string }) {
  const t = useT();
  const command = useCommand();
  const [url, setUrl] = useState<string | null>(null);
  return (
    <div style={{ marginTop: 12 }}>
      {!url && (
        <button
          className="btn acc"
          disabled={command.pending}
          onClick={async () => {
            const token = newJobLinkToken();
            const outcome = await command.send("IssueJobLink", { requestId, token });
            if (outcome.status === "accepted") setUrl(jobLinkUrl(token));
          }}
        >
          {t("IssueJobLink")}
        </button>
      )}
      {url && (
        <div className="note s">
          <div>{t("linkReady")}</div>
          <div className="mono" data-testid="job-link">
            {url}
          </div>
          <div className="acts">
            <a
              className="btn ok sm"
              href={`https://wa.me/?text=${encodeURIComponent(url)}`}
              target="_blank"
              rel="noreferrer"
            >
              {t("shareWhatsApp")}
            </a>
            <button className="btn gh sm" onClick={() => navigator.clipboard?.writeText(url)}>
              {t("copy")}
            </button>
          </div>
        </div>
      )}
      <RefusalNote refusal={command.refusal} />
    </div>
  );
}
