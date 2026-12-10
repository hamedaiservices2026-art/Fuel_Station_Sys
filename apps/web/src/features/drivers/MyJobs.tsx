import { useCommand } from "../../app/backend-context";
import { useT } from "../../app/i18n";
import {
  jobViewOf,
  OPEN_FOR_DRIVER,
  type Catalog,
  type JobView,
  type RequestRow,
} from "@okten/client";
import { DriverJobSteps } from "../job-link/JobLinkPage";

export { jobViewOf };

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
