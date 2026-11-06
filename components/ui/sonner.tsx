"use client";

import { Toaster as Sonner, type ToasterProps } from "sonner";
import { Icon } from "@/components/ui/icon";

// M3 snackbar: inverse-surface, cantos extra-small (4px), body-medium, ação em
// inverse-primary e elevação nível 3. Tema claro/escuro segue o sistema.
const Toaster = (props: ToasterProps) => (
  <Sonner
    theme="system"
    position="bottom-center"
    containerAriaLabel="Notificações"
    className="toaster group"
    icons={{
      success: <Icon name="check_circle" size={20} />,
      info: <Icon name="info" size={20} />,
      warning: <Icon name="warning" size={20} />,
      error: <Icon name="error" size={20} />,
      loading: (
        <Icon name="progress_activity" size={20} className="animate-spin" />
      ),
      close: <Icon name="close" size={20} />,
    }}
    toastOptions={{
      unstyled: true,
      classNames: {
        toast:
          "flex w-full min-h-12 items-center gap-3 rounded-m3-xs bg-inverse-surface py-3.5 pr-2 pl-4 text-body-m text-inverse-on-surface shadow-elevation-3 sm:w-(--width)",
        title: "text-body-m",
        description: "text-body-m",
        icon: "flex shrink-0 items-center",
        content: "flex flex-1 flex-col gap-1",
        actionButton:
          "state-layer ml-auto h-10 shrink-0 cursor-pointer rounded-m3-full px-3 text-label-l text-inverse-primary",
        cancelButton:
          "state-layer h-10 shrink-0 cursor-pointer rounded-m3-full px-3 text-label-l text-inverse-on-surface",
        closeButton:
          "state-layer flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-m3-full text-inverse-on-surface",
      },
    }}
    {...props}
  />
);

export { Toaster };
