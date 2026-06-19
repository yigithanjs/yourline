import React from "react";
import { UiLocaleProvider } from "@/components/ui-locale-provider";

export function renderWithUiLocale(node: React.ReactElement): React.ReactElement {
  return <UiLocaleProvider>{node}</UiLocaleProvider>;
}
