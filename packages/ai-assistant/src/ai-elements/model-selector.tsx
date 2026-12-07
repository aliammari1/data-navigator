"use client";

import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@dn/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@dn/ui/popover";
import { cn } from "@dn/ui/utils";
import type { ComponentProps } from "react";

/**
 * shadcn/ui AI Elements — ModelSelector
 *
 * Composable, keyboard-navigable model picker built on Popover + Command.
 * Matches the AI Elements ModelSelector API for picking local/offline models.
 */
export type ModelSelectorProps = ComponentProps<typeof Popover>;

export function ModelSelector(props: ModelSelectorProps) {
  return <Popover {...props} />;
}

export type ModelSelectorTriggerProps = ComponentProps<typeof PopoverTrigger>;

export function ModelSelectorTrigger(props: ModelSelectorTriggerProps) {
  return <PopoverTrigger {...props} />;
}

export type ModelSelectorContentProps = ComponentProps<typeof PopoverContent>;

export function ModelSelectorContent({
  className,
  children,
  align = "end",
  sideOffset = 8,
  ...props
}: ModelSelectorContentProps) {
  return (
    <PopoverContent
      align={align}
      sideOffset={sideOffset}
      className={cn("w-[400px] max-w-[95vw] p-0 overflow-hidden", className)}
      {...props}
    >
      <Command className="**:data-[slot=command-input-wrapper]:h-10">{children}</Command>
    </PopoverContent>
  );
}

export type ModelSelectorInputProps = ComponentProps<typeof CommandInput>;

export function ModelSelectorInput({ className, ...props }: ModelSelectorInputProps) {
  return <CommandInput className={cn("h-10 text-xs", className)} {...props} />;
}

export type ModelSelectorListProps = ComponentProps<typeof CommandList>;

export function ModelSelectorList({ className, ...props }: ModelSelectorListProps) {
  return <CommandList className={cn("max-h-[380px]", className)} {...props} />;
}

export type ModelSelectorEmptyProps = ComponentProps<typeof CommandEmpty>;

export function ModelSelectorEmpty({ className, ...props }: ModelSelectorEmptyProps) {
  return (
    <CommandEmpty
      className={cn("py-6 text-center text-xs text-muted-foreground", className)}
      {...props}
    />
  );
}

export type ModelSelectorGroupProps = ComponentProps<typeof CommandGroup>;

export function ModelSelectorGroup(props: ModelSelectorGroupProps) {
  return <CommandGroup {...props} />;
}

export type ModelSelectorItemProps = ComponentProps<typeof CommandItem>;

export function ModelSelectorItem({ className, ...props }: ModelSelectorItemProps) {
  return (
    <CommandItem
      className={cn("flex items-center justify-between gap-2 py-2 px-2.5", className)}
      {...props}
    />
  );
}

export type ModelSelectorSeparatorProps = ComponentProps<typeof CommandSeparator>;

export function ModelSelectorSeparator(props: ModelSelectorSeparatorProps) {
  return <CommandSeparator {...props} />;
}

export type ModelSelectorNameProps = ComponentProps<"span">;

export function ModelSelectorName({ className, ...props }: ModelSelectorNameProps) {
  return (
    <span className={cn("flex-1 truncate text-left text-xs font-medium", className)} {...props} />
  );
}
