import type { Profile } from "@okten/client";
import { useMe, useOutboxSync } from "../lib/app-context";
import { Loading, Screen } from "../ui/kit";
import { MyJobs } from "./MyJobs";
import { OfficeOnly } from "./OfficeOnly";
import { SignIn } from "./SignIn";
import { StationHome } from "./StationHome";

/** Sign in, then the screens for the person's role (default 65). */
export function Home() {
  const me = useMe();
  if (me.isLoading)
    return (
      <Screen>
        <Loading />
      </Screen>
    );
  if (!me.data) return <SignIn />;
  return <SignedIn me={me.data} />;
}

function SignedIn({ me }: { me: Profile }) {
  useOutboxSync();
  switch (me.role) {
    case "driver":
      return <MyJobs me={me} />;
    case "station_supervisor":
      return <StationHome me={me} />;
    default:
      return <OfficeOnly me={me} />;
  }
}
