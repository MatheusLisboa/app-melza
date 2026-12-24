import * as React from "react";

import { cn } from "@/lib/utils";

const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          "flex h-11 w-full rounded-lg border border-(--color-line) bg-input px-3 py-2 text-base text-(--color-text) shadow-none transition-colors file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-(--color-text) placeholder:text-(--color-text-3) focus-visible:border-(--color-text) focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-(--color-text)/10 disabled:cursor-not-allowed disabled:opacity-50 md:text-sm scheme-light dark:scheme-dark",
          className
        )}
        ref={ref}
        {...props}
      />
    );
  }
);
Input.displayName = "Input";

export { Input };
