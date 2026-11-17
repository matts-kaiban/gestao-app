import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

const TYPESCALE = ["display", "headline", "title", "body", "label"].flatMap(
  (role) => ["l", "m", "s"].map((size) => `${role}-${size}`),
);

// Ensina ao tailwind-merge os nomes M3 que ele não reconhece sozinho:
// sem isso, `text-title-m` seria tratado como cor e sumiria ao lado de `text-on-primary`.
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-size": [{ text: TYPESCALE }],
      // Cantos M3 (rounded-m3-xs…): sem isso, `rounded-m3-xs` e `rounded-[14px]`
      // ficariam juntos e o vencedor dependeria da ordem no CSS gerado.
      rounded: [
        {
          rounded: [
            "m3-none",
            "m3-xs",
            "m3-sm",
            "m3-md",
            "m3-lg",
            "m3-xl",
            "m3-full",
          ],
        },
      ],
      shadow: [
        {
          shadow: [
            "elevation-0",
            "elevation-1",
            "elevation-2",
            "elevation-3",
            "elevation-4",
            "elevation-5",
          ],
        },
      ],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
