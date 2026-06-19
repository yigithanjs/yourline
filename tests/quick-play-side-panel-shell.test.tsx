import React, { createRef } from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { QuickPlaySidePanelShell } from "@/components/quick-play/quick-play-side-panel-shell";

describe("quick-play-side-panel-shell", () => {
  let host: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    host.remove();
  });

  it("renders only the active phase content", () => {
    act(() => {
      root.render(
        <QuickPlaySidePanelShell
          sidePanelRef={createRef<HTMLElement>()}
          phase="summary"
          playContent={<div>play panel</div>}
          summaryContent={<div>summary panel</div>}
          revealContent={<div>reveal panel</div>}
        />,
      );
    });

    expect(host.textContent).toContain("summary panel");
    expect(host.textContent).not.toContain("play panel");
    expect(host.textContent).not.toContain("reveal panel");
  });
});
