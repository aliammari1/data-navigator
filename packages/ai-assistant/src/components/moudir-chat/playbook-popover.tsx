"use client";

/**
 * Moudir composer playbook slash commands — the `/` counterpart to the `@`
 * mention popover. Typing a leading `/` surfaces the operational playbooks
 * (`/bilan`, `/ecarts`, `/qualite`, `/passation`); selecting one splices the
 * slash command into the prompt as visible plain text. The send path
 * (chat-session-adapter) parses it back out and forwards `playbook` to the
 * Rust runtime, which preloads the playbook skill and restricts its tools.
 *
 * Detection mirrors `detectMention`: the popover only tracks the token at the
 * caret, focus stays in the textarea, and the composer drives the highlight
 * with Arrow/Enter while the mouse drives it via cmdk hover/click.
 */

import { Popover, PopoverAnchor, PopoverContent } from "@dn/ui/popover";
import { Command as CommandPrimitive } from "cmdk";
import { Terminal } from "lucide-react";
import type { ReactNode } from "react";
import type { PlaybookDescriptor } from "../../contracts/index.js";

/** A leading `/token` sitting at the caret (the playbook being typed). */
export interface PlaybookQuery {
  /** Text after the "/" (may be empty right after "/"). */
  query: string;
  /** Index of the "/" in the textarea value. */
  start: number;
}

/**
 * Read the leading playbook token at `caret`, or null when the caret is not
 * inside one. The "/" must be the first non-whitespace character (the parser
 * in operations-playbooks is leading-only too) and the token may contain
 * letters only — anything else (a space, a digit, punctuation) ends it.
 */
export function detectPlaybookQuery(value: string, caret: number): PlaybookQuery | null {
  const start = value.length - value.trimStart().length;
  if (value[start] !== "/" || caret < start + 1) return null;
  const token = value.slice(start, caret);
  if (!/^\/[A-Za-z]*$/.test(token)) return null;
  return { query: token.slice(1), start };
}

/**
 * Splice `<slashCommand> ` over the token spanning `[start, caret)` and
 * return the next value plus the caret position just after the command.
 */
export function applyPlaybook(
  value: string,
  start: number,
  caret: number,
  slashCommand: string,
): { value: string; caret: number } {
  const head = value.slice(0, start);
  const tail = value.slice(caret);
  const inserted = `${slashCommand} `;
  return { value: head + inserted + tail, caret: head.length + inserted.length };
}

// ─── Popover ────────────────────────────────────────────────────────────────

interface PlaybookPopoverProps {
  /** Whether the playbook list is showing. */
  open: boolean;
  /** Playbooks matching the typed token; the composer keeps catalog order. */
  items: readonly PlaybookDescriptor[];
  /** Currently highlighted playbook id (composer-driven for keyboard, cmdk for mouse). */
  activeId: string | null;
  onActiveIdChange: (id: string) => void;
  onSelect: (item: PlaybookDescriptor) => void;
  onOpenChange: (open: boolean) => void;
  /** The composer box — becomes the popover's positioning anchor. */
  children: ReactNode;
}

/**
 * Controlled playbook list. `shouldFilter={false}` — the composer has already
 * filtered `items` by the token, so cmdk here only renders, highlights, and
 * scrolls the active row into view.
 */
export function PlaybookPopover({
  open,
  items,
  activeId,
  onActiveIdChange,
  onSelect,
  onOpenChange,
  children,
}: PlaybookPopoverProps) {
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverAnchor asChild>
        <div className="w-full">{children}</div>
      </PopoverAnchor>
      <PopoverContent
        side="top"
        align="start"
        sideOffset={8}
        onOpenAutoFocus={(event) => event.preventDefault()}
        onCloseAutoFocus={(event) => event.preventDefault()}
        onMouseDown={(event) => event.preventDefault()}
        className="w-[min(24rem,calc(100vw-2rem))] gap-0 p-0"
        data-testid="moudir-playbook-popover"
      >
        <CommandPrimitive
          shouldFilter={false}
          value={activeId ?? ""}
          onValueChange={onActiveIdChange}
          className="flex max-h-80 flex-col overflow-hidden rounded-md bg-popover text-popover-foreground"
        >
          <CommandPrimitive.List className="max-h-80 overflow-x-hidden overflow-y-auto scroll-py-1 p-1">
            <CommandPrimitive.Empty className="px-2 py-6 text-center text-sm text-muted-foreground">
              Aucun playbook
            </CommandPrimitive.Empty>
            <CommandPrimitive.Group
              className="overflow-hidden p-1 [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:font-mono [&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:tracking-[0.16em] [&_[cmdk-group-heading]]:text-muted-foreground [&_[cmdk-group-heading]]:uppercase"
              heading="Playbooks opérationnels"
            >
              {items.map((item) => (
                <CommandPrimitive.Item
                  key={item.id}
                  value={item.id}
                  data-testid={`playbook-item-${item.id}`}
                  onSelect={() => onSelect(item)}
                  className="flex cursor-pointer items-start gap-2 rounded-md px-2 py-1.5 text-sm outline-hidden select-none data-[selected=true]:bg-ai/10 data-[selected=true]:text-ai"
                >
                  <Terminal className="mt-0.5 size-3.5 shrink-0 text-ai" />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline gap-2">
                      <span className="shrink-0 font-mono text-[11px] font-medium">
                        {item.slashCommand}
                      </span>
                      <span className="truncate font-medium">{item.titleFr}</span>
                    </span>
                    <span className="mt-0.5 block text-[11px] leading-snug text-muted-foreground line-clamp-2">
                      {item.descriptionFr}
                    </span>
                  </span>
                </CommandPrimitive.Item>
              ))}
            </CommandPrimitive.Group>
          </CommandPrimitive.List>
        </CommandPrimitive>
      </PopoverContent>
    </Popover>
  );
}
