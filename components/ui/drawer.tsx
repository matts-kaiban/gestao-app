"use client";

import type * as React from "react";
import { Drawer as DrawerPrimitive } from "@base-ui/react/drawer";
import { cn } from "@/lib/utils";

// M3 modal bottom sheet: surface-container-low, cantos superiores extra-large (28px),
// alça de 32×4px, largura máxima de 640px, scrim 32% e elevação nível 1.
// Arrastar para baixo fecha (swipeDirection "down", padrão do Base UI).

function Drawer(props: DrawerPrimitive.Root.Props) {
  return <DrawerPrimitive.Root data-slot="drawer" {...props} />;
}

function DrawerTrigger(props: DrawerPrimitive.Trigger.Props) {
  return <DrawerPrimitive.Trigger data-slot="drawer-trigger" {...props} />;
}

function DrawerPortal(props: DrawerPrimitive.Portal.Props) {
  return <DrawerPrimitive.Portal data-slot="drawer-portal" {...props} />;
}

function DrawerClose(props: DrawerPrimitive.Close.Props) {
  return <DrawerPrimitive.Close data-slot="drawer-close" {...props} />;
}

function DrawerOverlay({
  className,
  ...props
}: DrawerPrimitive.Backdrop.Props) {
  return (
    <DrawerPrimitive.Backdrop
      data-slot="drawer-overlay"
      className={cn(
        "fixed inset-0 z-50 min-h-dvh bg-scrim/32 opacity-[calc(1-var(--drawer-swipe-progress,0))] transition-opacity duration-(--md-sys-motion-duration-medium2) ease-standard data-ending-style:opacity-0 data-starting-style:opacity-0 data-swiping:duration-0",
        className,
      )}
      {...props}
    />
  );
}

function DrawerContent({
  className,
  children,
  showHandle = true,
  ...props
}: DrawerPrimitive.Popup.Props & { showHandle?: boolean }) {
  return (
    <DrawerPortal>
      <DrawerOverlay />
      <DrawerPrimitive.Viewport
        data-slot="drawer-viewport"
        className="fixed inset-0 z-50 flex items-end justify-center"
      >
        <DrawerPrimitive.Popup
          data-slot="drawer-popup"
          className={cn(
            "flex max-h-[calc(100dvh-4.5rem)] w-full max-w-160 flex-col rounded-t-m3-xl bg-surface-container-low text-on-surface shadow-elevation-1 outline-none",
            "translate-y-(--drawer-swipe-movement-y) transition-[translate] duration-(--md-sys-motion-duration-medium4) ease-emphasized-decelerate will-change-transform",
            "data-starting-style:translate-y-full data-ending-style:translate-y-full data-ending-style:duration-(--md-sys-motion-duration-short4) data-ending-style:ease-emphasized-accelerate data-swiping:duration-0",
            className,
          )}
          {...props}
        >
          {showHandle && (
            <div
              data-slot="drawer-handle"
              aria-hidden="true"
              className="mx-auto mt-4 mb-2 h-1 w-8 shrink-0 cursor-grab rounded-m3-full bg-on-surface-variant/40"
            />
          )}
          <DrawerPrimitive.Content
            data-slot="drawer-content"
            className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain px-6 pt-2 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
          >
            {children}
          </DrawerPrimitive.Content>
        </DrawerPrimitive.Popup>
      </DrawerPrimitive.Viewport>
    </DrawerPortal>
  );
}

function DrawerHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="drawer-header"
      className={cn("flex flex-col gap-1", className)}
      {...props}
    />
  );
}

function DrawerFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="drawer-footer"
      className={cn(
        "mt-auto flex flex-wrap items-center justify-end gap-2",
        className,
      )}
      {...props}
    />
  );
}

function DrawerTitle({ className, ...props }: DrawerPrimitive.Title.Props) {
  return (
    <DrawerPrimitive.Title
      data-slot="drawer-title"
      className={cn("text-title-l text-on-surface", className)}
      {...props}
    />
  );
}

function DrawerDescription({
  className,
  ...props
}: DrawerPrimitive.Description.Props) {
  return (
    <DrawerPrimitive.Description
      data-slot="drawer-description"
      className={cn("text-body-m text-on-surface-variant", className)}
      {...props}
    />
  );
}

export {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerOverlay,
  DrawerPortal,
  DrawerTitle,
  DrawerTrigger,
};
