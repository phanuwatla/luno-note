import React from "react";
import { BriefcaseBusiness, type AppIconProps } from "@/components/shared/AppIcon";

export function BriefcaseBusinessIcon({ className = "h-4 w-4", ...props }: AppIconProps) {
  return <BriefcaseBusiness className={className} aria-hidden="true" {...props} />;
}
