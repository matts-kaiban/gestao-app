"use client";

import { useSyncExternalStore } from "react";
import { QuickCapture } from "@/components/inbox/QuickCapture";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import type { InboxRow } from "@/lib/data/inbox";

// Abaixo de 600px (compact do M3) a captura abre como bottom sheet.
const COMPACT_QUERY = "(max-width: 599px)";

function subscribe(onChange: () => void) {
  const media = window.matchMedia(COMPACT_QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

function useIsCompact() {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(COMPACT_QUERY).matches,
    () => false,
  );
}

type CaptureDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: (item: InboxRow) => void;
};

/** Captura rápida do FAB: diálogo no computador, bottom sheet no celular. */
export function CaptureDialog({
  open,
  onOpenChange,
  onSaved,
}: CaptureDialogProps) {
  const compact = useIsCompact();

  if (compact) {
    return (
      <Drawer open={open} onOpenChange={onOpenChange}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>Capturar ideia</DrawerTitle>
          </DrawerHeader>
          <QuickCapture mode="inline" onSaved={onSaved} />
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Capturar ideia</DialogTitle>
        </DialogHeader>
        <QuickCapture mode="inline" onSaved={onSaved} />
      </DialogContent>
    </Dialog>
  );
}
