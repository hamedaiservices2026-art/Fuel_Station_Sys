import { useState } from "react";
import { useT } from "../../app/i18n";
import { Field } from "../../app/ui";
import { useDrivers } from "./DriversPanel";

const TYPED = "";

/**
 * Accept a job, or change its driver (release 2): pick one of the carrier's driver accounts and
 * type the truck plate. On Accept, a driver without an account can still be typed by name and
 * mobile; they then work the job through a Job link.
 */
export function DriverPickForm({
  type,
  pending,
  onSubmit,
}: {
  type: "CarrierAccept" | "AssignDriver";
  pending: boolean;
  onSubmit: (payload: object) => void;
}) {
  const t = useT();
  const drivers = (useDrivers().data ?? []).filter((d) => d.active);
  const [driverId, setDriverId] = useState<string | null>(null);
  const chosen = driverId ?? drivers[0]?.id ?? TYPED;
  const [plate, setPlate] = useState("");
  const [driverName, setDriverName] = useState("");
  const [driverMobile, setDriverMobile] = useState("");
  const typed = chosen === TYPED;
  return (
    <form
      className="form"
      style={{ marginTop: 12 }}
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(
          typed ? { driverName, driverMobile, plate, driverId: null } : { driverId: chosen, plate },
        );
      }}
    >
      <Field label={t("driver")}>
        <select value={chosen} onChange={(e) => setDriverId(e.target.value)}>
          {drivers.map((d) => (
            <option key={d.id} value={d.id}>
              {d.fullName}
            </option>
          ))}
          {type === "CarrierAccept" && <option value={TYPED}>{t("typedDriver")}</option>}
        </select>
      </Field>
      {typed && (
        <>
          <Field label={t("fullName")}>
            <input required value={driverName} onChange={(e) => setDriverName(e.target.value)} />
          </Field>
          <Field label={t("mobile")}>
            <input
              required
              inputMode="tel"
              value={driverMobile}
              onChange={(e) => setDriverMobile(e.target.value)}
            />
          </Field>
        </>
      )}
      <Field label={t("plate")}>
        <input required value={plate} onChange={(e) => setPlate(e.target.value)} />
      </Field>
      <button className="btn acc" disabled={pending || (type === "AssignDriver" && typed)}>
        {t(type)}
      </button>
    </form>
  );
}
