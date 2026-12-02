export const VALID_ICON_PACK_IDS = [
  "lucide",
  "tabler",
  "phosphor",
  "phosphor-duotone",
  "remix",
  "iconoir",
] as const;

export type IconPackId = (typeof VALID_ICON_PACK_IDS)[number];
export type IconPack = IconPackId;

export function isIconPackId(value: unknown): value is IconPackId {
  return typeof value === "string" && (VALID_ICON_PACK_IDS as readonly string[]).includes(value);
}
