/** Scoped automated accessibility checks: dialog primitive (Radix) + labelled input. */
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

describe("scoped a11y: dialog and labelled form controls", () => {
  it("open dialog has accessible dialog role, labelled controls, and description", () => {
    const { getByLabelText, getByRole } = render(
      <Dialog open>
        <DialogContent aria-describedby="a11y-desc">
          <DialogHeader>
            <DialogTitle>Invite peer</DialogTitle>
            <DialogDescription id="a11y-desc">
              Enter a pairing code to join the session.
            </DialogDescription>
          </DialogHeader>
          <Label htmlFor="a11y-code">Pairing code</Label>
          <Input id="a11y-code" inputMode="numeric" autoComplete="one-time-code" />
          <DialogFooter>
            <Button type="submit">Join</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>,
    );
    expect(getByLabelText("Pairing code")).toBeInTheDocument();
    expect(getByRole("dialog")).toBeInTheDocument();
    expect(getByRole("heading", { name: "Invite peer" })).toBeInTheDocument();
    expect(getByRole("dialog")).toHaveAttribute("aria-describedby", "a11y-desc");
  });
});
