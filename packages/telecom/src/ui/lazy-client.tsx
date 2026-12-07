"use client";

import {
  type Attributes,
  type ComponentProps,
  type ComponentType,
  type ExoticComponent,
  type JSXElementConstructor,
  lazy,
  type ReactNode,
  Suspense,
  useSyncExternalStore,
} from "react";

interface LazyClientOptions {
  /** Kept for call-site parity with the previous loader; the component always renders client-side only. */
  ssr?: boolean;
  loading?: () => ReactNode;
}

const subscribeNever = () => () => {};

/**
 * Client-only lazy component: renders `loading` on the server and during the
 * first client render, then suspends on the dynamic import. Replaces the app
 * framework's dynamic loader so the package stays framework-agnostic.
 */
// biome-ignore lint/suspicious/noExplicitAny: component props are inferred from the loaded module, as in the framework loader this replaces
type AnyComponent = JSXElementConstructor<any> | ExoticComponent<any>;

export function dynamic<Component extends AnyComponent>(
  loader: () => Promise<{ default: Component }>,
  options: LazyClientOptions = {},
): ComponentType<ComponentProps<Component>> {
  type Props = ComponentProps<Component>;
  const Lazy = lazy(loader as unknown as () => Promise<{ default: ComponentType<Props> }>);
  const renderFallback = () => options.loading?.() ?? null;

  function LazyClient(props: Props) {
    const mounted = useSyncExternalStore(
      subscribeNever,
      () => true,
      () => false,
    );
    if (!mounted) return <>{renderFallback()}</>;
    return (
      <Suspense fallback={renderFallback()}>
        <Lazy {...(props as Props & Attributes)} />
      </Suspense>
    );
  }

  return LazyClient;
}
