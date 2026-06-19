import { Suspense } from "react";
import { SidebarProvider } from "@/components/sidebar-context";
import { BoardThemeProvider } from "@/components/board-theme-provider";
import { NavigationLoadingIndicator } from "@/components/navigation-loading-indicator";
import { ThemeBootstrap } from "@/components/theme-bootstrap";
import { UiLocaleProvider } from "@/components/ui-locale-provider";

export default function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <SidebarProvider>
      <UiLocaleProvider>
        <ThemeBootstrap />
        <BoardThemeProvider />
        <Suspense fallback={null}>
          <NavigationLoadingIndicator />
        </Suspense>
        {children}
      </UiLocaleProvider>
    </SidebarProvider>
  );
}
