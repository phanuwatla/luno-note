import React from "react";
import { PanelRightClose, type AppIconProps } from "@/components/shared/AppIcon";

export const PanelRightCloseIcon = ({ className = "", ...props }: AppIconProps) => (
  <PanelRightClose className={className} {...props} />
);
