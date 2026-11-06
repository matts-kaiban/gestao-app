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
