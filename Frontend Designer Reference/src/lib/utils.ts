import { type ClassValue, clsx } from "clsx"
import { twMerge } from "tailwind-merge"

/**
 * Utility to merge conditional class names with Tailwind's specificity rules.
 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/**
 * Generic no-op promise helper useful for optimistic transitions.
 */
export const sleep = (ms: number) =>
  new Promise((resolve) => setTimeout(resolve, ms))

