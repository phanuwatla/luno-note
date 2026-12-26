import React from "react";
import { PanelRightOpen, type AppIconProps } from "@/components/shared/AppIcon";

export const PanelRightOpenIcon = ({ className = "", ...props }: AppIconProps) => (
  <PanelRightOpen className={className} {...props} />
);
