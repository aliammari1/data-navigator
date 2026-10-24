import { expect, userEvent, within } from "storybook/test";

type ScopedCanvas = ReturnType<typeof within>;

/** Expand a collapsible section and wait for animated content (Framer Motion). */
export async function expandCollapsibleSection(
  canvas: ScopedCanvas,
  sectionTitle: RegExp | string,
  visibleContent: RegExp | string,
): Promise<void> {
  const header = await canvas.findByRole("button", { name: sectionTitle });
  await userEvent.click(header);
  await expect(await canvas.findByText(visibleContent)).toBeInTheDocument();
}

/** Radix Select: open trigger then pick option by accessible name. */
export async function selectRadixOption(
  canvas: ScopedCanvas,
  triggerName: string | RegExp,
  optionName: string | RegExp,
): Promise<void> {
  await userEvent.click(await canvas.findByRole("combobox", { name: triggerName }));
  const portal = within(document.body);
  await userEvent.click(await portal.findByRole("option", { name: optionName }));
}
