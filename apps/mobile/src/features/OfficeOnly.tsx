import { Linking } from "react-native";
import type { Profile } from "@okten/client";
import { useT } from "../lib/i18n";
import { TopBar } from "../ui/top-bar";
import { Button, Card, Note, Screen } from "../ui/kit";

export const WEB_APP_URL = "https://hamedaiservices2026-art.github.io/Fuel_Station_Sys/";

/** Office roles work in the web app (default 65). */
export function OfficeOnly({ me }: { me: Profile }) {
  const t = useT();
  return (
    <Screen header={<TopBar me={me} title={t(me.role)} />}>
      <Card>
        <Note tone="info">{t("useWebApp")}</Note>
        <Button
          tone="primary"
          label={t("openWebApp")}
          onPress={() => void Linking.openURL(WEB_APP_URL)}
        />
      </Card>
    </Screen>
  );
}
