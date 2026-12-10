import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { profiles } from "../backend/demo/seed";
import { useBackend } from "./backend-context";
import { LangSwitch, useT } from "./i18n";
import { Wordmark } from "./brand";

export function SignIn() {
  const t = useT();
  const backend = useBackend();
  const client = useQueryClient();
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [wrong, setWrong] = useState(false);
  const [busy, setBusy] = useState(false);

  const signIn = async (c: string, p: string) => {
    setBusy(true);
    const me = await backend.signIn(c, p);
    setBusy(false);
    setWrong(!me);
    if (me) client.setQueryData(["me"], me);
  };

  return (
    <div className="login">
      <form
        className="lcard"
        onSubmit={(e) => {
          e.preventDefault();
          void signIn(code, password);
        }}
      >
        <div className="row">
          <h1>{t("signIn")}</h1>
          <LangSwitch />
        </div>
        {backend.mode === "demo" && <div className="note i">{t("demoBanner")}</div>}
        <label className="f">
          <span>{t("userCode")}</span>
          <input value={code} onChange={(e) => setCode(e.target.value)} autoComplete="username" />
        </label>
        <label className="f">
          <span>{t("password")}</span>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
          />
        </label>
        {wrong && (
          <div className="note e" role="alert">
            {t("wrongSignIn")}
          </div>
        )}
        <button className="btn acc big" disabled={busy}>
          {t("signIn")}
        </button>
        {backend.mode === "demo" && (
          <>
            <div className="mut sm">{t("demoAccounts")}</div>
            <div className="accounts">
              {profiles.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className="btn gh sm"
                  onClick={() => void signIn(p.code, "okten-demo")}
                >
                  {p.code} · {t(p.role)}
                </button>
              ))}
            </div>
          </>
        )}
      </form>
      <div className="lside">
        <Wordmark sub={t("railSub")} />
        <p>{t("tagline")}</p>
        <ol className="route lroute" aria-hidden="true">
          {["new", "approved", "assigned", "in_transit", "delivered", "completed"].map((s, i) => (
            <li key={s} className={i < 3 ? "past" : i === 3 ? "here" : ""}>
              <i />
              <span data-label={t(s)} />
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
