import React from "react";
import { PenLine, type AppIconProps } from "@/components/shared/AppIcon";

export function PenLineIcon({ className = "h-4 w-4", ...props }: AppIconProps) {
  return <PenLine className={className} aria-hidden="true" {...props} />;
}
