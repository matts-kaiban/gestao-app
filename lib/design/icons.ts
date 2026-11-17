/**
 * Ícones Material Symbols usados no app. A fonte do Google baixa só estes
 * (parâmetro `icon_names`), por isso um ícone novo precisa entrar aqui,
 * mantendo a ordem alfabética (exigência do Google Fonts).
 */
export const ICON_NAMES = [
  "account_tree",
  "add",
  "arrow_back",
  "arrow_downward",
  "arrow_upward",
  "attach_file",
  "auto_awesome",
  "bookmark",
  "bookmark_add",
  "calendar_month",
  "calendar_today",
  "call_split",
  "check",
  "check_circle",
  "checklist",
  "chevron_left",
  "chevron_right",
  "close",
  "cloud",
  "dashboard",
  "delete",
  "description",
  "download",
  "drag_indicator",
  "edit",
  "edit_note",
  "error",
  "event_busy",
  "expand_more",
  "filter_list",
  "flag",
  "folder",
  "folder_copy",
  "format_bold",
  "format_italic",
  "format_list_bulleted",
  "format_list_numbered",
  "help",
  "hourglass_empty",
  "inbox",
  "info",
  "label",
  "language",
  "light_mode",
  "lightbulb",
  "link",
  "list",
  "login",
  "logout",
  "mail",
  "more_vert",
  "notifications",
  "open_in_new",
  "palette",
  "play_arrow",
  "progress_activity",
  "remove",
  "repeat",
  "schedule",
  "school",
  "search",
  "settings",
  "shield",
  "star",
  "stars",
  "stop_circle",
  "subdirectory_arrow_right",
  "swap_horiz",
  "task_alt",
  "timeline",
  "today",
  "tune",
  "upload_file",
  "view_kanban",
  "warning",
  "widgets",
  "work",
] as const;

export type IconName = (typeof ICON_NAMES)[number];

const FONTS_CSS2 = "https://fonts.googleapis.com/css2";
/** Outlined, tamanho óptico 24, peso 400, FILL 0..1 (o 1 só no item ativo da navegação), grade 0. */
const FAMILY = "Material+Symbols+Outlined:opsz,wght,FILL,GRAD@24,400,0..1,0";

/** URL da folha de estilos do Google Fonts com só os ícones pedidos. */
export function materialSymbolsHref(
  names: readonly IconName[] = ICON_NAMES,
): string {
  const iconNames = [...new Set(names)].sort().join(",");
  return `${FONTS_CSS2}?family=${FAMILY}&icon_names=${iconNames}&display=block`;
}
