import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { Profile } from "../backend/types";
import { DriversPanel } from "../features/drivers/DriversPanel";
import { MyJobs } from "../features/drivers/MyJobs";
import { JobLinkPage } from "../features/job-link/JobLinkPage";
import { NotificationBell } from "../features/notifications/NotificationBell";
import { Dashboard } from "../features/reports/Dashboard";
import { ReportsPage } from "../features/reports/ReportsPage";
import { OfficeForms } from "../features/requests/OfficeForms";
import { RequestList } from "../features/requests/RequestList";
import { GoLiveForm, useGoLiveAt } from "../features/settings/GoLivePanel";
import { SettingsPage } from "../features/settings/SettingsPage";
import { ShiftsPage } from "../features/shifts/ShiftsPage";
import { ShiftClosePage } from "../features/shift-close/ShiftClosePage";
import { RaiseRequestForm } from "../features/station/RaiseRequestForm";
import { StockPanel } from "../features/station/StockPanel";
import {
  outboxOf,
  useBackend,
  useCatalog,
  useMe,
  useOutboxSync,
  useRequests,
} from "./backend-context";
import { OutboxBar } from "../offline/OutboxBar";
import { LangSwitch, useT } from "./i18n";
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
  station_supervisor: ["tabStation", "tabShift", "tabShifts", "tabReports"],
  movement_supervisor: ["tabRequests", "tabShifts", "tabReports"],
  management: ["tabDashboard", "tabRequests", "tabShifts", "tabReports", "tabSettings"],
  dispatcher: ["tabJobs", "tabDrivers"],
  driver: ["tabMyJobs"],
};

function Shell({ me }: { me: Profile }) {
  const t = useT();
  const backend = useBackend();
  const client = useQueryClient();
  const catalog = useCatalog();
  const requests = useRequests();
  const tabs = TABS[me.role];
  useOutboxSync();
  const [tab, setTab] = useState(tabs[0] ?? "");
  const station = catalog.data?.stations.find((s) => s.id === me.stationId);

  return (
    <div className="app">
      <aside className="noprint">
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
          <LangSwitch />
          <button
            className="btn acc sm"
            onClick={async () => {
              // Default 58: unsent steps stay on the phone until the same person signs in again.
              const mine = (await outboxOf(backend).items()).filter((i) => i.owner === me.id);
              if (mine.length > 0 && !window.confirm(t("signOutUnsent"))) return;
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
        <div className="top noprint">
          <h2>{t(tab)}</h2>
          <div className="row">
            <OutboxBar />
            {backend.mode === "demo" && <span className="pill warn">Demo</span>}
            <NotificationBell />
          </div>
        </div>
        <main>
          {tab === "tabSettings" ? (
            <SettingsPage />
          ) : tab === "tabDrivers" ? (
            <DriversPanel />
          ) : !catalog.data || !requests.data ? (
            <p className="mut">{t("loading")}</p>
          ) : tab === "tabMyJobs" ? (
            <MyJobs requests={requests.data} catalog={catalog.data} />
          ) : tab === "tabDashboard" ? (
            <Dashboard catalog={catalog.data} requests={requests.data} />
          ) : tab === "tabReports" ? (
            <ReportsPage me={me} catalog={catalog.data} />
          ) : tab === "tabShifts" ? (
            <ShiftsPage me={me} catalog={catalog.data} />
          ) : tab === "tabShift" && me.stationId ? (
            <ShiftTab stationId={me.stationId} />
          ) : (
            <>
              {tab === "tabStation" && me.stationId && (
                <>
                  <StockPanel stationId={me.stationId} catalog={catalog.data} />
                  <RaiseRequestForm stationId={me.stationId} catalog={catalog.data} />
                </>
              )}
              {tab === "tabRequests" && me.role === "movement_supervisor" && (
                <OfficeForms catalog={catalog.data} />
              )}
              <RequestList requests={requests.data} me={me} catalog={catalog.data} />
            </>
          )}
        </main>
      </div>
    </div>
  );
}

/** A station closes shifts once it is live; before that, its supervisor types the opening figures. */
function ShiftTab({ stationId }: { stationId: string }) {
  const t = useT();
  const catalog = useCatalog();
  const live = useGoLiveAt(stationId);
  if (!catalog.data || live.isLoading) return <p className="mut">{t("loading")}</p>;
  if (!live.data)
    return (
      <div className="card">
        <h3>{t("goLive")}</h3>
        <p className="note">{t("needsGoLive")}</p>
        <GoLiveForm stationId={stationId} />
      </div>
    );
  return <ShiftClosePage stationId={stationId} catalog={catalog.data} />;
}
