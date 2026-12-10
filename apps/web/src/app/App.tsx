import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { Profile } from "../backend/types";
import { JobLinkPage } from "../features/job-link/JobLinkPage";
import { RequestList } from "../features/requests/RequestList";
import { ShiftClosePage } from "../features/shift-close/ShiftClosePage";
import { RaiseRequestForm } from "../features/station/RaiseRequestForm";
import { StockPanel } from "../features/station/StockPanel";
import { useBackend, useCatalog, useMe, useRequests } from "./backend-context";
import { useLang, useT } from "./i18n";
import { SignIn } from "./SignIn";

/** The hash path, so the built app works from any static folder: #/j/<token> is a Job link. */
function useHashPath(): string {
  const [path, setPath] = useState(() => location.hash.slice(1) || "/");
  useEffect(() => {
    const onChange = () => setPath(location.hash.slice(1) || "/");
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  return path;
}

export function App() {
  const path = useHashPath();
  const me = useMe();
  const t = useT();
  const link = path.match(/^\/j\/([\w-]+)$/);
  if (link?.[1]) return <JobLinkPage token={link[1]} />;
  if (me.isLoading) return <p className="mut">{t("loading")}</p>;
  if (!me.data) return <SignIn />;
  return <Shell me={me.data} />;
}

const TABS: Record<Profile["role"], string[]> = {
  station_supervisor: ["tabStation", "tabShift"],
  movement_supervisor: ["tabRequests"],
  management: ["tabRequests"],
  dispatcher: ["tabJobs"],
};

function Shell({ me }: { me: Profile }) {
  const t = useT();
  const { lang, setLang } = useLang();
  const backend = useBackend();
  const client = useQueryClient();
  const catalog = useCatalog();
  const requests = useRequests();
  const tabs = TABS[me.role];
  const [tab, setTab] = useState(tabs[0] ?? "");
  const station = catalog.data?.stations.find((s) => s.id === me.stationId);

  return (
    <div className="app">
      <aside>
        <div className="logo">
          <b>OKTEN</b>
          <small>{t("appName")}</small>
        </div>
        <nav className="nav">
          {tabs.map((key) => (
            <button key={key} className={tab === key ? "on" : ""} onClick={() => setTab(key)}>
              {t(key)}
            </button>
          ))}
        </nav>
        <div className="ubox">
          <div>
            <b>{me.fullName}</b>
            {t(me.role)}
            {station && ` · ${station.code}`}
          </div>
          <button className="btn gh sm" onClick={() => setLang(lang === "ar" ? "en" : "ar")}>
            {t("language")}
          </button>
          <button
            className="btn acc sm"
            onClick={async () => {
              await backend.signOut();
              client.removeQueries({ predicate: (q) => q.queryKey[0] !== "me" });
              client.setQueryData(["me"], null);
            }}
          >
            {t("signOut")}
          </button>
        </div>
      </aside>
      <div>
        <div className="top">
          <h2>{t(tab)}</h2>
          {backend.mode === "demo" && <span className="pill warn">Demo</span>}
        </div>
        <main>
          {!catalog.data || !requests.data ? (
            <p className="mut">{t("loading")}</p>
          ) : tab === "tabShift" && me.stationId ? (
            <ShiftClosePage stationId={me.stationId} catalog={catalog.data} />
          ) : (
            <>
              {tab === "tabStation" && me.stationId && (
                <>
                  <StockPanel stationId={me.stationId} catalog={catalog.data} />
                  <RaiseRequestForm stationId={me.stationId} catalog={catalog.data} />
                </>
              )}
              <RequestList requests={requests.data} me={me} catalog={catalog.data} />
            </>
          )}
        </main>
      </div>
    </div>
  );
}
