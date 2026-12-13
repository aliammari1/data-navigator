/**
 * Single side-effect entry that binds every host port `@dn/telecom` needs.
 * Forwarding shims import it so legacy paths keep working; the composition root
 * should import it once and the shim imports can then be dropped.
 */
import "./query-host";
import "./settings-host";
import "./date-report-host";
import "./export-host";
import "./ui-host";
import "./runtime-host";
import "./shell-host";
