import type { ButtonHTMLAttributes } from "react";
import "./button.css";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "quiet";
};

export function Button({ variant = "primary", className, ...rest }: Props) {
  return (
    <button className={`button button-${variant}${className ? ` ${className}` : ""}`} {...rest} />
  );
}
