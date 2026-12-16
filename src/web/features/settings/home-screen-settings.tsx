import { messages } from "../../../shared/messages.ts";
import { useMedia } from "../../ui/use-media.ts";

function deviceKind(): "iphone" | "android" | "computer" {
  const agent = typeof navigator === "undefined" ? "" : navigator.userAgent;
  if (/iPhone|iPad/i.test(agent)) return "iphone";
  if (/Android/i.test(agent)) return "android";
  return "computer";
}

/** AC-010.9: the Home Screen steps for this device, and when this page is already the app. */
export function HomeScreenSettings() {
  const displayStandalone = useMedia("(display-mode: standalone)");
  const navigatorStandalone =
    typeof navigator !== "undefined" &&
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  const standalone = displayStandalone || navigatorStandalone;
  const kind = deviceKind();

  return (
    <div className="settings-section-body settings-home-screen">
      {standalone ? <p role="status">{messages.homeScreenUsing}</p> : null}
      <p>
        {kind === "iphone"
          ? messages.homeScreenIphone
          : kind === "android"
            ? messages.homeScreenAndroid
            : messages.homeScreenComputer}
      </p>
    </div>
  );
}
