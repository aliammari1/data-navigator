/** RTL directionality: Arabic prose paragraphs render right-to-left via dir="auto". */
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MessageContent } from "@/features/data-formulator/components/moudir-chat/message-content";

describe("message-content directionality", () => {
  it("wraps prose paragraphs with dir=auto (Arabic RTL, French/English unchanged)", () => {
    const { container } = render(
      <MessageContent
        content={"Résumé du rapport.\n\nTotal des transactions : 12."}
        enabled={false}
        proseClassName="prose"
      />,
    );
    const paras = container.querySelectorAll('div[dir="auto"]');
    expect(paras.length).toBeGreaterThan(0);
  });

  it("applies the same dir=auto wrapper to Arabic content", () => {
    const { container } = render(
      <MessageContent
        content={"تقرير المعاملات اليومية.\n\nإجمالي المعاملات 12."}
        enabled={false}
        proseClassName="prose"
      />,
    );
    const paras = container.querySelectorAll('div[dir="auto"]');
    expect(paras.length).toBeGreaterThan(0);
    expect(container.textContent).toContain("12");
  });
});
