import * as React from "react";
import { ListTodo, type AppIconProps } from "@/components/shared/AppIcon";

export const ListTodoIcon = React.forwardRef<SVGSVGElement, AppIconProps>((props, ref) => (
  <ListTodo ref={ref} {...props} />
));
ListTodoIcon.displayName = "ListTodoIcon";
