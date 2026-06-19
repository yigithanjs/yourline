"use client";

export const MASTERY_PATH_CONNECTOR_STYLE_KEY = "yourline.dashboard.connector-style.v1";
export const MASTERY_PATH_CONTAINER_BACKGROUND_VISIBLE_KEY =
  "yourline.dashboard.path-container-background-visible.v1";

export const MASTERY_PATH_CONNECTOR_STYLES = ["standard", "wavy"] as const;

export type MasteryPathConnectorStyle = (typeof MASTERY_PATH_CONNECTOR_STYLES)[number];

export const defaultMasteryPathConnectorStyle: MasteryPathConnectorStyle = "standard";
export const defaultMasteryPathContainerBackgroundVisible = true;

export function sanitizeMasteryPathConnectorStyle(value: unknown): MasteryPathConnectorStyle {
  void value;
  return defaultMasteryPathConnectorStyle;
}

export function sanitizeMasteryPathContainerBackgroundVisible(value: unknown): boolean {
  void value;
  return defaultMasteryPathContainerBackgroundVisible;
}

export function readMasteryPathConnectorStyle(): MasteryPathConnectorStyle {
  return defaultMasteryPathConnectorStyle;
}

export function readMasteryPathContainerBackgroundVisible(): boolean {
  return defaultMasteryPathContainerBackgroundVisible;
}

export function writeMasteryPathConnectorStyle(
  value: MasteryPathConnectorStyle,
): MasteryPathConnectorStyle {
  void value;
  if (typeof window !== "undefined") {
    window.localStorage.removeItem(MASTERY_PATH_CONNECTOR_STYLE_KEY);
  }
  return defaultMasteryPathConnectorStyle;
}

export function writeMasteryPathContainerBackgroundVisible(value: boolean): boolean {
  void value;
  if (typeof window !== "undefined") {
    window.localStorage.removeItem(MASTERY_PATH_CONTAINER_BACKGROUND_VISIBLE_KEY);
  }
  return defaultMasteryPathContainerBackgroundVisible;
}
