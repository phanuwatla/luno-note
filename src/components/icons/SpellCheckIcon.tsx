import React from "react";
import { SpellCheck, type AppIconProps } from "@/components/shared/AppIcon";

export function SpellCheckIcon({ className = "h-4 w-4", ...props }: AppIconProps) {
  return <SpellCheck className={className} aria-hidden="true" {...props} />;
}
