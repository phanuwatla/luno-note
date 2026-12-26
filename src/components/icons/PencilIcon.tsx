import React from "react";
import { Pencil, type AppIconProps } from "@/components/shared/AppIcon";

export function PencilIcon({ className = "h-4 w-4", ...props }: AppIconProps) {
  return <Pencil className={className} aria-hidden="true" {...props} />;
}
