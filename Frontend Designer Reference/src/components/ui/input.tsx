import * as React from "react"
import { cn } from "@/lib/utils"

export interface InputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string
  error?: string
  helperText?: string
  leftIcon?: React.ReactNode
  rightIcon?: React.ReactNode
  containerClassName?: string
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  (
    {
      label,
      error,
      helperText,
      leftIcon,
      rightIcon,
      className,
      containerClassName,
      id,
      required,
      disabled,
      ...props
    },
    ref,
  ) => {
    const fallbackId = React.useId()
    const inputId = id ?? fallbackId
    const describedBy =
      error || helperText ? `${inputId}-description` : undefined

    return (
      <div
        className={cn("flex w-full flex-col gap-1.5 text-sm", containerClassName)}
      >
        {label ? (
          <label
            htmlFor={inputId}
            className="flex items-center gap-1 text-sm font-medium text-foreground"
          >
            {label}
            {required ? (
              <span className="text-error-500" aria-hidden>
                *
              </span>
            ) : null}
          </label>
        ) : null}
        <div
          className={cn(
            "flex w-full items-center gap-2 rounded-lg border border-input bg-background px-3 py-2 text-base shadow-sm transition focus-within:ring-2 focus-within:ring-primary focus-within:ring-offset-0",
            disabled && "opacity-50",
            error && "border-error-500 focus-within:ring-error-500",
          )}
        >
          {leftIcon ? (
            <span className="text-muted-foreground" aria-hidden>
              {leftIcon}
            </span>
          ) : null}
          <input
            id={inputId}
            ref={ref}
            className={cn(
              "flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none disabled:cursor-not-allowed",
              className,
            )}
            aria-invalid={Boolean(error)}
            aria-describedby={describedBy}
            required={required}
            disabled={disabled}
            {...props}
          />
          {rightIcon ? (
            <span className="text-muted-foreground" aria-hidden>
              {rightIcon}
            </span>
          ) : null}
        </div>
        {error ? (
          <p
            id={describedBy}
            role="alert"
            className="text-sm font-medium text-error-600"
          >
            {error}
          </p>
        ) : helperText ? (
          <p id={describedBy} className="text-sm text-muted-foreground">
            {helperText}
          </p>
        ) : null}
      </div>
    )
  },
)
Input.displayName = "Input"

