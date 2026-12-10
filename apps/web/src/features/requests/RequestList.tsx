import type { Catalog, Profile, RequestRow } from "../../backend/types";
import { useT } from "../../app/i18n";
import { FINISHED, waitsFor } from "./actions";
import { RequestCard } from "./RequestCard";

/** Requests in three groups: waiting for this user, in progress, finished. */
export function RequestList({
  requests,
  me,
  catalog,
}: {
  requests: RequestRow[];
  me: Profile;
  catalog: Catalog;
}) {
  const t = useT();
  if (requests.length === 0) return <p className="mut">{t("noRequests")}</p>;
  const groups = [
    { key: "needsYou", rows: requests.filter((r) => waitsFor(r, me)) },
    {
      key: "inProgress",
      rows: requests.filter((r) => !waitsFor(r, me) && !FINISHED.has(r.status)),
    },
    { key: "finished", rows: requests.filter((r) => !waitsFor(r, me) && FINISHED.has(r.status)) },
  ];
  return (
    <>
      {groups
        .filter((g) => g.rows.length > 0)
        .map((g) => (
          <section key={g.key}>
            <div className="sub">
              {t(g.key)} ({g.rows.length})
            </div>
            {g.rows.map((r) => (
              <RequestCard key={r.id} request={r} me={me} catalog={catalog} requests={requests} />
            ))}
          </section>
        ))}
    </>
  );
}
