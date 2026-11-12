import React from "react";
import { cn } from "@/lib/utils";

export interface BadgeProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: "default" | "secondary" | "outline" | "success" | "warning" | "destructive";
}

export function Badge({ className, variant = "default", ...props }: BadgeProps) {
  return (
    <div
      className={cn(
        "inline-flex items-center rounded-md border px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-zinc-950 focus:ring-offset-2",
        {
          "border-transparent bg-zinc-900 text-zinc-50 hover:bg-zinc-800 dark:bg-zinc-50 dark:text-zinc-900":
            variant === "default",
          "border-transparent bg-zinc-100 text-zinc-900 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-50":
            variant === "secondary",
          "border-zinc-200 text-zinc-950 dark:border-zinc-800 dark:text-zinc-50":
            variant === "outline",
          "border-transparent bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300":
            variant === "success",
          "border-transparent bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300":
            variant === "warning",
          "border-transparent bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300":
            variant === "destructive",
        },
        className
      )}
      {...props}
    />
  );
}
