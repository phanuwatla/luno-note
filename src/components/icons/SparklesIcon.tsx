import React from "react";
import { Sparkles, type AppIconProps } from "@/components/shared/AppIcon";

export function SparklesIcon({ className = "h-4 w-4", ...props }: AppIconProps) {
  return <Sparkles className={className} aria-hidden="true" {...props} />;
}
