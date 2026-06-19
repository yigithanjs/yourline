import React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { StockfishInsightPanel } from "@/components/chess/stockfish-insight-panel";

describe("stockfish-insight-panel", () => {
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

  it("matches empty analysis rows to the configured line count", () => {
    act(() => {
      root.render(
        <StockfishInsightPanel
          enabled
          onToggle={() => undefined}
          toggleTitle="Hide analysis"
          loading
          loadingLabel="Analyzing"
          evalText="--"
          depthLabel={null}
          canGoDeeper={false}
          onGoDeeper={() => undefined}
          goDeeperTitle="Go deeper"
          goDeeperAria="Go deeper"
          lines={[]}
          lineCount={1}
          showLineText={false}
        />,
      );
    });

    expect(host.querySelectorAll('div[aria-hidden="true"]')).toHaveLength(1);
  });

  it("fires the deeper-analysis action when enabled", () => {
    const onGoDeeper = vi.fn();

    act(() => {
      root.render(
        <StockfishInsightPanel
          enabled
          onToggle={() => undefined}
          toggleTitle="Hide analysis"
          loading={false}
          loadingLabel="Analyzing"
          evalText="+0.2"
          depthLabel="d6"
          canGoDeeper
          onGoDeeper={onGoDeeper}
          goDeeperTitle="Go deeper"
          goDeeperAria="Go deeper"
          lines={[]}
          lineCount={1}
          showLineText={false}
        />,
      );
    });

    const button = host.querySelector<HTMLButtonElement>('button[aria-label="Go deeper"]');
    expect(button?.disabled).toBe(false);
    act(() => {
      button?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(onGoDeeper).toHaveBeenCalledTimes(1);
  });

  it("keeps a stable evaluation visible without loading dots during deeper analysis", () => {
    act(() => {
      root.render(
        <StockfishInsightPanel
          enabled
          onToggle={() => undefined}
          toggleTitle="Hide analysis"
          loading
          loadingLabel="Analyzing"
          evalText="+1.4"
          depthLabel="d12"
          canGoDeeper={false}
          onGoDeeper={() => undefined}
          goDeeperTitle="Go deeper"
          goDeeperAria="Go deeper"
          lines={[]}
          lineCount={1}
          showLineText={false}
        />,
      );
    });

    expect(host.textContent).toContain("+1.4");
    expect(host.querySelector('[aria-label="Analyzing"]')).toBeNull();
  });
});
