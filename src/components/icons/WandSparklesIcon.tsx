import React from "react";
import { WandSparkles, type AppIconProps } from "@/components/shared/AppIcon";

export function WandSparklesIcon({ className = "h-4 w-4", ...props }: AppIconProps) {
  return <WandSparkles className={className} aria-hidden="true" {...props} />;
}
