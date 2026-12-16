import type { ButtonHTMLAttributes, Ref } from "react";
import "./button.css";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "quiet";
  ref?: Ref<HTMLButtonElement>;
  /** AC-010.6: offline, the control stays reachable, says it is unavailable and points to the line. */
  needsConnection?: boolean;
};

export function Button({
  variant = "primary",
  className,
  needsConnection = false,
  onClick,
  ...rest
}: Props) {
  return (
    <button
      className={`button button-${variant}${className ? ` ${className}` : ""}`}
      {...rest}
      aria-disabled={needsConnection || rest["aria-disabled"] ? true : undefined}
      aria-describedby={needsConnection ? "offline-line" : rest["aria-describedby"]}
      onClick={(event) => {
        if (needsConnection) {
          event.preventDefault();
          document.getElementById("offline-line")?.focus();
          return;
        }
        onClick?.(event);
      }}
    />
  );
}
