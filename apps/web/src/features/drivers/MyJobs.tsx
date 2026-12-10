import { useCommand } from "../../app/backend-context";
import { useT } from "../../app/i18n";
import type { Catalog, JobView, RequestRow } from "../../backend/types";
import { DriverJobSteps } from "../job-link/JobLinkPage";

/** Jobs a signed-in driver still has steps on: accepted (load) or in transit (QR, deliver). */
const OPEN_FOR_DRIVER = new Set(["accepted", "in_transit"]);

/** A request as the Job link page shows it, so both driver screens share one set of steps. */
export function jobViewOf(r: RequestRow, catalog: Catalog): JobView {
  const station = catalog.stations.find((s) => s.id === r.deliveryStationId);
  return {
    requestId: r.id,
    no: r.no,
    status: r.status,
    productCode: catalog.products.find((p) => p.id === r.productId)?.code ?? "",
    requestedLitres: r.requestedLitres,
    station: station
      ? { code: station.code, nameAr: station.nameAr, nameEn: station.nameEn }
      : null,
    customerName: r.customerName,
    bookingNo: r.booking?.bookingNo ?? null,
    bookedLitres: r.booking?.bookedLitres ?? null,
    driverName: r.job?.driverName ?? null,
    plate: r.job?.plate ?? null,
    loadedLitres: r.job?.loadedLitres ?? null,
    deliveredLitres: r.job?.deliveredLitres ?? null,
    qr: r.job?.qr ?? null,
  };
}

/**
 * A signed-in driver's open jobs (release 2). Row-level security already limits the requests to
 * the jobs given to this driver; the list keeps those with a step left for them.
 */
export function MyJobs({ requests, catalog }: { requests: RequestRow[]; catalog: Catalog }) {
  const t = useT();
  const open = requests.filter((r) => OPEN_FOR_DRIVER.has(r.status));
  if (open.length === 0) return <div className="note i">{t("noOpenJobs")}</div>;
  return (
    <div className="driver">
      {open.map((r) => (
        <MyJob key={r.id} job={jobViewOf(r, catalog)} />
      ))}
    </div>
  );
}

function MyJob({ job }: { job: JobView }) {
  const command = useCommand();
  return <DriverJobSteps job={job} command={command} />;
}
