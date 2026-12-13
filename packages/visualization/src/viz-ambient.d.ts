/**
 * Ambient declaration for CSS side-effect imports (e.g. `uplot/dist/uPlot.min.css`).
 * The host bundler handles these at build time; this keeps `tsc` happy in isolation.
 */
declare module "*.css";
