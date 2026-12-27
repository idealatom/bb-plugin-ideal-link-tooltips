import { definePluginApp } from "@get-bb/plugin-sdk/app";
import { Links, ThreadNavigation } from "./links";

export default definePluginApp((app) => {
  app.slots.experimental_appOverlay({ id: "links", component: Links });
  app.slots.experimental_threadHeaderRow({ id: "thread-navigation", component: ThreadNavigation });
});
