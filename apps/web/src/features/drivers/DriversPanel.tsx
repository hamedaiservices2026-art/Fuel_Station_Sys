import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useBackend, useCommand } from "../../app/backend-context";
import { useT } from "../../app/i18n";
import { Field, RefusalNote } from "../../app/ui";
import type { DriverRow } from "../../backend/types";

export function useDrivers() {
  const backend = useBackend();
  return useQuery({ queryKey: ["drivers"], queryFn: () => backend.drivers() });
}

/**
 * The dispatcher's drivers (release 2, grilling decision 4): add a driver account, set a new
 * password, or retire one who left. Drivers sign in with a code and password like everyone else.
 */
export function DriversPanel() {
  const t = useT();
  const drivers = useDrivers();
  const [adding, setAdding] = useState(false);
  return (
    <div className="card" data-testid="drivers-panel">
      <div className="row">
        <h3>{t("tabDrivers")}</h3>
        <button className="btn sm acc" onClick={() => setAdding(!adding)}>
          {t("addDriver")}
        </button>
      </div>
      {adding && <NewDriverForm onDone={() => setAdding(false)} />}
      {drivers.isLoading ? (
        <p className="mut">{t("loading")}</p>
      ) : (
        <table className="t stack">
          <thead>
            <tr>
              <th>
                {t("userCode")} · {t("fullName")}
              </th>
              <th>{t("mobile")}</th>
              <th>{t("active")}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {(drivers.data ?? []).map((d) => (
              <DriverLine key={d.id} driver={d} />
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

function DriverLine({ driver: d }: { driver: DriverRow }) {
  const t = useT();
  const { send, pending, refusal } = useCommand();
  const [password, setPassword] = useState<string | null>(null);
  return (
    <>
      <tr>
        <td className="lead">
          <span className="mono">{d.code}</span>
          <b>{d.fullName}</b>
        </td>
        <td className="num" data-label={t("mobile")}>
          {d.phone}
        </td>
        <td data-label={t("active")}>
          <span className={`pill ${d.active ? "ok" : ""}`}>
            {t(d.active ? "active" : "retired")}
          </span>
        </td>
        <td className="wide">
          {d.active && (
            <div className="acts">
              <button
                className="btn sm gh"
                onClick={() => setPassword(password === null ? "" : null)}
              >
                {t("ResetDriverPassword")}
              </button>
              <button
                className="btn sm bad"
                disabled={pending}
                onClick={() => void send("RetireDriver", { profileId: d.id })}
              >
                {t("RetireDriver")}
              </button>
            </div>
          )}
        </td>
      </tr>
      {(password !== null || refusal) && (
        <tr>
          <td colSpan={4} className="wide">
            {password !== null && (
              <form
                className="form"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const outcome = await send("ResetDriverPassword", { profileId: d.id, password });
                  if (outcome.status === "accepted") setPassword(null);
                }}
              >
                <Field label={t("password")}>
                  <input
                    type="password"
                    minLength={8}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </Field>
                <button className="btn sm acc" disabled={pending}>
                  {t("save")}
                </button>
              </form>
            )}
            <RefusalNote refusal={refusal} />
          </td>
        </tr>
      )}
    </>
  );
}

function NewDriverForm({ onDone }: { onDone: () => void }) {
  const t = useT();
  const { send, pending, refusal } = useCommand();
  const [form, setForm] = useState({ fullName: "", mobile: "", code: "", password: "" });
  // The code follows the mobile number until the dispatcher types one of their own.
  const [codeTyped, setCodeTyped] = useState(false);
  const code = codeTyped ? form.code : form.mobile;
  return (
    <form
      className="form"
      style={{ margin: "12px 0" }}
      onSubmit={async (e) => {
        e.preventDefault();
        const outcome = await send("CreateDriver", { ...form, code });
        if (outcome.status === "accepted") onDone();
      }}
    >
      <Field label={t("fullName")}>
        <input
          required
          value={form.fullName}
          onChange={(e) => setForm({ ...form, fullName: e.target.value })}
        />
      </Field>
      <Field label={t("mobile")}>
        <input
          required
          inputMode="tel"
          value={form.mobile}
          onChange={(e) => setForm({ ...form, mobile: e.target.value.trim() })}
        />
      </Field>
      <Field label={t("userCode")}>
        <input
          required
          value={code}
          onChange={(e) => {
            setCodeTyped(true);
            setForm({ ...form, code: e.target.value });
          }}
        />
      </Field>
      <Field label={t("password")}>
        <input
          type="password"
          minLength={8}
          required
          value={form.password}
          onChange={(e) => setForm({ ...form, password: e.target.value })}
        />
      </Field>
      <p className="note i sm">{t("driverCodeHint")}</p>
      <button className="btn acc" disabled={pending}>
        {t("save")}
      </button>
      <RefusalNote refusal={refusal} />
    </form>
  );
}
