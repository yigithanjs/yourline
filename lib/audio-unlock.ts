"use client";

import { prepareBoardSounds } from "./chess-move-sound";
import type { MutableRefObject } from "react";

type BrowserAudioWindow = Window & {
  webkitAudioContext?: typeof AudioContext;
};

const GESTURE_EVENTS = ["pointerdown", "mousedown", "touchstart", "touchend", "pointerup", "keydown"] as const;

let audioGestureTrackingStarted = false;
let audioGestureActivated = false;

function teardownAudioGestureTracking() {
  if (typeof window === "undefined") return;
  GESTURE_EVENTS.forEach((eventName) => {
    window.removeEventListener(eventName, handleAudioGestureActivation, true);
  });
}

function handleAudioGestureActivation() {
  audioGestureActivated = true;
  teardownAudioGestureTracking();
}

export function startAudioUnlockTracking(): void {
  if (typeof window === "undefined") return;
  if (audioGestureActivated || window.navigator.userActivation?.hasBeenActive) {
    audioGestureActivated = true;
    return;
  }
  if (audioGestureTrackingStarted) return;
  audioGestureTrackingStarted = true;
  GESTURE_EVENTS.forEach((eventName) => {
    window.addEventListener(eventName, handleAudioGestureActivation, {
      capture: true,
      passive: true,
    });
  });
}

export function warmAudioContextOnFirstGesture(
  audioRef: MutableRefObject<AudioContext | null>,
): () => void {
  if (typeof window === "undefined") return () => undefined;
  const warm = () => {
    const context = getUnlockedAudioContext(audioRef);
    if (!context) return;
    prepareBoardSounds(context);
    // Some mobile browsers accept activation only on release.
    if (context.state === "running") teardown();
  };
  const teardown = () => {
    GESTURE_EVENTS.forEach((eventName) => {
      window.removeEventListener(eventName, warm, true);
    });
  };
  GESTURE_EVENTS.forEach((eventName) => {
    window.addEventListener(eventName, warm, { capture: true, passive: true });
  });
  return teardown;
}

export function hasAudioUnlockGesture(): boolean {
  if (typeof window === "undefined") return false;
  if (!audioGestureActivated && window.navigator.userActivation?.hasBeenActive) {
    audioGestureActivated = true;
    teardownAudioGestureTracking();
  }
  return audioGestureActivated;
}

export function getUnlockedAudioContext(
  audioRef: MutableRefObject<AudioContext | null>,
): AudioContext | null {
  if (typeof window === "undefined") return null;
  startAudioUnlockTracking();
  if (!hasAudioUnlockGesture()) return null;

  const AudioCtx =
    window.AudioContext || (window as BrowserAudioWindow).webkitAudioContext;
  if (!AudioCtx) return null;

  if (!audioRef.current || audioRef.current.state === "closed") {
    try {
      audioRef.current = new AudioCtx();
    } catch {
      return null;
    }
  }

  if (audioRef.current.state !== "running") {
    void audioRef.current.resume().catch(() => undefined);
  }

  return audioRef.current;
}

export function closeUnlockedAudioContext(
  audioRef: MutableRefObject<AudioContext | null>,
): void {
  const context = audioRef.current;
  audioRef.current = null;
  if (!context) return;
  void context.close().catch(() => undefined);
}
