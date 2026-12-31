"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  getMaia2BrowserEngine, installMaia2BrowserAssets, isMaia2BrowserModelCached,
  type Maia2PredictOptions,
} from "@/lib/maia2/maia2-browser-engine";
import { chooseTrainingReply, type ReplyChoice, type ReplyProblem } from "@/lib/training-reply";

type Prompt = {
  problem: ReplyProblem;
  canReview: boolean;
  resolve: (choice: ReplyChoice) => void;
};

function ReplyDialog({ prompt }: { prompt: Prompt }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [status, setStatus] = useState("");
  const [pending, setPending] = useState(false);
  useEffect(() => {
    const node = dialog.current;
    node?.showModal();
    return () => node?.close();
  }, []);
  async function install() {
    setPending(true);
    setStatus("Preparing Maia…");
    try {
      await installMaia2BrowserAssets((progress) => {
        if (progress.phase === "downloading-model") {
          setStatus(`Downloading Maia · ${Math.round(progress.loadedBytes / 1e6)} MB`);
        } else setStatus("Preparing Maia…");
      });
      prompt.resolve("install");
    } catch {
      setStatus("Maia could not start. Retry or choose another option.");
      setPending(false);
    }
  }
  return (
    <dialog ref={dialog} aria-labelledby="reply-title" onCancel={(event) => {
      event.preventDefault();
      if (prompt.canReview) prompt.resolve("review");
    }} className="m-auto w-[min(92vw,26rem)] rounded-2xl border border-white/15 bg-club-panel p-6 text-white backdrop:bg-black/60">
      <h2 id="reply-title" className="text-xl font-bold">Choose a reply</h2>
      <p className="my-3 text-sm text-white/80">
        {prompt.problem === "missing" ? "Maia isn’t installed in this browser."
          : prompt.problem === "engine-error" ? "Stockfish couldn’t reply." : "Maia couldn’t reply."}
        {" "}Maia predicts human moves. Its model is about 11 MB plus runtime files. <a className="underline" href="https://github.com/yigithanjs/yourline/blob/main/docs/maia3.md" rel="noreferrer" target="_blank">Source and license</a>{" "}
        Stockfish plays its strongest available move.
      </p>
      <div className="grid gap-2">
        <button type="button" disabled={pending} className="rounded-lg bg-club-300 p-3 font-bold text-black" onClick={install}>
          {pending ? "Installing…" : prompt.problem === "missing" ? "Install and play Maia" : "Try Maia"}
        </button>
        <button type="button" className="rounded-lg border border-white/25 p-3" onClick={() => prompt.resolve("stockfish")}>
          {prompt.problem === "engine-error" ? "Retry Stockfish" : "Use Stockfish for this set"}
        </button>
        {prompt.canReview && <button type="button" className="p-2 underline" onClick={() => prompt.resolve("review")}>Review my moves now (practice only)</button>}
      </div>
      <p role="status" className="text-sm text-amber-100">{status}</p>
    </dialog>
  );
}

export function useTrainingReply() {
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  const pending = useRef<Prompt | null>(null);
  const stockfishSelected = useRef(false);
  const generation = useRef(0);
  const cancelReply = useCallback(() => {
    generation.current++;
    pending.current?.resolve("cancel");
  }, []);
  useEffect(() => cancelReply, [cancelReply]);

  const requestReply = useCallback((options: {
    position: Maia2PredictOptions;
    seed: string;
    historical: string | null;
    canReview: boolean;
    playStockfish: () => Promise<string | null>;
  }) => {
    cancelReply();
    const token = generation.current;
    return chooseTrainingReply({
      ...options,
      active: () => token === generation.current,
      stockfishSelected: stockfishSelected.current,
      cached: isMaia2BrowserModelCached,
      playMaia: async () => (await getMaia2BrowserEngine().play({
        ...options.position, sampling: "topK", topK: 3, temperature: 0.8, seed: options.seed,
      }))?.uci ?? null,
      ask: (problem) => new Promise<ReplyChoice>((resolve) => {
        const current: Prompt = {
          problem, canReview: options.canReview,
          resolve(choice) {
            if (pending.current !== current) return;
            pending.current = null;
            setPrompt(null);
            if (choice === "stockfish" || choice === "install") {
              stockfishSelected.current = choice === "stockfish";
            }
            resolve(choice);
          },
        };
        pending.current = current;
        setPrompt(current);
      }),
    });
  }, [cancelReply]);
  return { requestReply, cancelReply, replyDialog: prompt && <ReplyDialog prompt={prompt} /> };
}
