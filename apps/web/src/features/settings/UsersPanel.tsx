import { useState } from "react";
import { useCommand } from "../../app/backend-context";
import { useName, useT } from "../../app/i18n";
import { Field, RefusalNote } from "../../app/ui";
import type { Role, SettingsData } from "../../backend/types";
import { Editor } from "./Editor";

const ROLES: Role[] = ["management", "movement_supervisor", "station_supervisor", "dispatcher"];

/**
 * Users: Management makes each account (a code and a password; nobody signs up), edits names and
 * switches, and sets a new password when someone forgets theirs.
 */
export function UsersPanel({ data }: { data: SettingsData }) {
  const t = useT();
  const name = useName();
  const place = (u: SettingsData["users"][number]) =>
    u.stationId
      ? (data.stations.find((s) => s.id === u.stationId)?.code ?? "")
      : u.carrierId
        ? name(data.carriers.find((c) => c.id === u.carrierId))
        : "";
  return (
    <>
      <NewUserForm data={data} />
      <Editor
        kind="user"
        title={t("setUsers")}
        rows={data.users}
        blank={{}}
        addable={false}
        columns={[
          { label: t("code"), cell: (u) => <span className="mono">{u.code}</span> },
          { label: t("fullName"), cell: (u) => u.fullName },
          { label: t("role"), cell: (u) => t(u.role) },
          { label: `${t("station")} / ${t("carrier")}`, cell: place },
          {
            label: t("active"),
            cell: (u) => (
              <span className={`pill ${u.active ? "ok" : ""}`}>
                {t(u.active ? "active" : "inactive")}
              </span>
            ),
          },
        ]}
        fields={[
          { key: "fullName", label: t("fullName"), type: "text" },
          { key: "phone", label: t("mobile"), type: "text", optional: true },
          { key: "canChangeDeliveryStation", label: t("canChangeStation"), type: "bool" },
          { key: "active", label: t("active"), type: "bool" },
        ]}
      />
      <ResetPasswordForm data={data} />
    </>
  );
}

function NewUserForm({ data }: { data: SettingsData }) {
  const t = useT();
  const name = useName();
  const { send, pending, refusal } = useCommand();
  const empty = {
    code: "",
    fullName: "",
    role: "station_supervisor" as Role,
    stationId: "",
    carrierId: "",
    phone: "",
    password: "",
  };
  const [form, setForm] = useState(empty);
  const [created, setCreated] = useState(false);
  const set = (patch: Partial<typeof empty>) => {
    setCreated(false);
    setForm({ ...form, ...patch });
  };
  return (
    <form
      className="card"
      data-testid="new-user"
      onSubmit={async (e) => {
        e.preventDefault();
        const outcome = await send("CreateUser", {
          code: form.code,
          fullName: form.fullName,
          role: form.role,
          stationId: form.role === "station_supervisor" ? form.stationId || null : null,
          carrierId: form.role === "dispatcher" ? form.carrierId || null : null,
          phone: form.phone || null,
          password: form.password,
        });
        if (outcome.status === "accepted") {
          setForm(empty);
          setCreated(true);
        }
      }}
    >
      <h3>{t("newUser")}</h3>
      <div className="form">
        <Field label={t("userCode")}>
          <input
            dir="ltr"
            value={form.code}
            onChange={(e) => set({ code: e.target.value.toUpperCase() })}
            placeholder="ST-004"
          />
        </Field>
        <Field label={t("fullName")}>
          <input value={form.fullName} onChange={(e) => set({ fullName: e.target.value })} />
        </Field>
        <Field label={t("role")}>
          <select value={form.role} onChange={(e) => set({ role: e.target.value as Role })}>
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {t(r)}
              </option>
            ))}
          </select>
        </Field>
        {form.role === "station_supervisor" && (
          <Field label={t("station")}>
            <select value={form.stationId} onChange={(e) => set({ stationId: e.target.value })}>
              <option value="">{t("choose")}</option>
              {data.stations
                .filter((s) => s.active)
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} · {name(s)}
                  </option>
                ))}
            </select>
          </Field>
        )}
        {form.role === "dispatcher" && (
          <Field label={t("carrier")}>
            <select value={form.carrierId} onChange={(e) => set({ carrierId: e.target.value })}>
              <option value="">{t("choose")}</option>
              {data.carriers
                .filter((c) => c.active)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} · {name(c)}
                  </option>
                ))}
            </select>
          </Field>
        )}
        <Field label={t("mobile")}>
          <input dir="ltr" value={form.phone} onChange={(e) => set({ phone: e.target.value })} />
        </Field>
        <Field label={t("newPassword")}>
          <input
            type="password"
            autoComplete="new-password"
            value={form.password}
            onChange={(e) => set({ password: e.target.value })}
          />
        </Field>
      </div>
      <RefusalNote refusal={refusal} />
      {created && (
        <div className="note i" role="status" style={{ marginTop: 10 }}>
          {t("userCreated")}
        </div>
      )}
      <div className="acts">
        <button className="btn acc" type="submit" disabled={pending}>
          {t("createUser")}
        </button>
      </div>
    </form>
  );
}

function ResetPasswordForm({ data }: { data: SettingsData }) {
  const t = useT();
  const { send, pending, refusal } = useCommand();
  const [profileId, setProfileId] = useState("");
  const [password, setPassword] = useState("");
  const [done, setDone] = useState(false);
  return (
    <form
      className="card"
      onSubmit={async (e) => {
        e.preventDefault();
        const outcome = await send("ResetPassword", { profileId, password });
        setDone(outcome.status === "accepted");
        if (outcome.status === "accepted") setPassword("");
      }}
    >
      <h3>{t("resetPassword")}</h3>
      <div className="form">
        <Field label={t("userCode")}>
          <select
            value={profileId}
            onChange={(e) => {
              setProfileId(e.target.value);
              setDone(false);
            }}
          >
            <option value="">{t("choose")}</option>
            {data.users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.code} · {u.fullName}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("newPassword")}>
          <input
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </Field>
      </div>
      <RefusalNote refusal={refusal} />
      {done && (
        <div className="note i" role="status" style={{ marginTop: 10 }}>
          {t("passwordSet")}
        </div>
      )}
      <div className="acts">
        <button className="btn" type="submit" disabled={pending || !profileId}>
          {t("resetPassword")}
        </button>
      </div>
    </form>
  );
}
