import { DesktopChromeProvider, DesktopFilesProvider } from "@dn/desktop/ui";
import type { ComponentType } from "react";
import { desktopChromeHost } from "./chrome-host";
import { desktopFilesHost } from "./files-host";

/** Wraps a `@dn/desktop` surface with the app chrome and file-surface host bindings. */
export function bindFiles<Props extends object>(
  Surface: ComponentType<Props>,
): ComponentType<Props> {
  const Bound = (props: Props) => (
    <DesktopChromeProvider host={desktopChromeHost}>
      <DesktopFilesProvider host={desktopFilesHost}>
        <Surface {...props} />
      </DesktopFilesProvider>
    </DesktopChromeProvider>
  );
  Bound.displayName = `WithDesktopFiles(${Surface.displayName ?? Surface.name ?? "Surface"})`;
  return Bound;
}
