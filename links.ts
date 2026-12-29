import { useEffect, useRef } from "react";
import {
  experimental_usePluginId,
  useBbContext,
  useBbNavigate,
  useRpc,
  useSdk,
  useSettings,
  type ExperimentalThreadHeaderRowProps,
} from "@get-bb/plugin-sdk/app";
import { mountFavicons } from "./favicons";
import { mountLocalLinks } from "./local-links";
import { mountThreadLinks } from "./thread-links";
import { mountTooltips } from "./tooltips";
import type { rpcContract } from "./server";

/** Navigation of each thread on screen. bb opens a file in a thread's panel only for a component inside that thread. */
const threadNavigation = new Map<string, ReturnType<typeof useBbNavigate>>();

/** Mounted in every thread for its navigation. Renders nothing. */
export function ThreadNavigation({ threadId }: ExperimentalThreadHeaderRowProps) {
  const navigate = useBbNavigate();
  useEffect(() => {
    threadNavigation.set(threadId, navigate);
    return () => {
      if (threadNavigation.get(threadId) === navigate) threadNavigation.delete(threadId);
    };
  }, [threadId, navigate]);
  return null;
}

/** Runs what the settings turn on. Renders nothing: the links belong to bb. */
export function Links() {
  const pluginId = experimental_usePluginId();
  const rpc = useRpc<typeof rpcContract>();
  const sdk = useSdk();
  const navigate = useBbNavigate();
  const focusedThread = useRef<string | null>(null);
  focusedThread.current = useBbContext().threadId;
  // Undefined while loading: nothing shows then, so a feature that is off does not flash.
  const { values } = useSettings();
  const loaded = values !== undefined;
  const showTooltips = values?.tooltips === true;
  const showSiteIcons = values?.siteIcons === true;
  const iconSource = String(values?.iconSource);
  const showFileIcons = values?.fileIcons === true;

  useEffect(() => (showTooltips ? mountTooltips() : undefined), [showTooltips]);
  useEffect(() => (showSiteIcons ? mountFavicons(pluginId, iconSource) : undefined), [showSiteIcons, pluginId, iconSource]);
  useEffect(() => {
    if (!loaded) return;
    return mountLocalLinks({
      rpc,
      focusedThread: () => focusedThread.current,
      openFile: (threadId, options) => threadNavigation.get(threadId ?? "")?.experimental_openFilePreview(options) ?? false,
      showIcons: showFileIcons,
    });
  }, [rpc, loaded, showFileIcons]);
  useEffect(() => mountThreadLinks(sdk, navigate.toThread), [sdk, navigate]);
  return null;
}
