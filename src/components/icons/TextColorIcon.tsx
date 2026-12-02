import React from "react";

export function TextColorIcon({
  color,
  className = "h-4 w-4",
}: {
  color?: string;
  className?: string;
}) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="m6 16 6-12 6 12" />
      <path d="M8 12h8" />
      <path d="M4 21h16" stroke={color || "currentColor"} strokeWidth="3" />
    </svg>
  );
}
