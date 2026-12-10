import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { profiles } from "../backend/demo/seed";
import { useBackend } from "./backend-context";
import { useLang, useT } from "./i18n";

export function SignIn() {
  const t = useT();
  const { lang, setLang } = useLang();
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
          <b style={{ fontSize: 24, letterSpacing: 3, color: "var(--navy)" }}>OKTEN</b>
          <button
            type="button"
            className="btn gh sm"
            onClick={() => setLang(lang === "ar" ? "en" : "ar")}
          >
            {t("language")}
          </button>
        </div>
        <h2 style={{ margin: 0 }}>{t("signIn")}</h2>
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
        <button className="btn acc" disabled={busy}>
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
        <h1>{t("appName")}</h1>
        <p>
          {lang === "ar"
            ? "طلبات الوقود، حجز أرامكو، مهام النقل، استلام المحطات وإغلاق الورديات في مكان واحد."
            : "Fuel requests, Aramco bookings, carrier jobs, station receipts and shift close in one place."}
        </p>
      </div>
    </div>
  );
}
