import { Link, useLocation, useRouter } from "@tanstack/react-router";
import { type AnchorHTMLAttributes, type ReactNode, useMemo } from "react";

/**
 * String-href navigation that portable packages receive through their host ports.
 * App code navigates with typed `useNavigate`/`<Link to>` instead.
 */
export interface HostRouter {
  push: (href: string) => void;
  replace: (href: string) => void;
  refresh: () => void;
}

/** Binds package navigation ports to the TanStack router. */
export function useHostRouter(): HostRouter {
  const router = useRouter();
  return useMemo(
    () => ({
      push: (href) => {
        void router.navigate({ href });
      },
      replace: (href) => {
        void router.navigate({ href, replace: true });
      },
      refresh: () => {
        void router.invalidate();
      },
    }),
    [router],
  );
}

/** Current pathname for package ports that track the active page. */
export function useHostPathname(): string {
  return useLocation({ select: (location) => location.pathname });
}

/** Current query string as `URLSearchParams` for package ports. */
export function useHostSearchParams(): URLSearchParams {
  const searchStr = useLocation({ select: (location) => location.searchStr });
  return useMemo(() => new URLSearchParams(searchStr), [searchStr]);
}

interface HrefLinkProps extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> {
  href: string;
  replace?: boolean;
  children?: ReactNode;
}

const EXTERNAL_HREF = /^(https?:|mailto:|tel:)/i;
const LINK_BASE = "http://link.invalid";

/** Router link for package ports that hand over a plain href; external targets stay plain anchors. */
export function HrefLink({ href, replace, children, ...rest }: HrefLinkProps) {
  if (EXTERNAL_HREF.test(href.trim())) {
    return (
      <a href={href} {...rest}>
        {children}
      </a>
    );
  }
  // Split the href so its query string becomes router search params instead of part of the path.
  const url = new URL(href, LINK_BASE);
  return (
    <Link
      to={url.pathname}
      search={Object.fromEntries(url.searchParams)}
      hash={url.hash.slice(1) || undefined}
      replace={replace}
      {...rest}
    >
      {children}
    </Link>
  );
}
