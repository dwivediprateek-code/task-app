import type { ButtonHTMLAttributes, Ref } from "react";
import "./button.css";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "quiet";
  ref?: Ref<HTMLButtonElement>;
};

export function Button({ variant = "primary", className, ...rest }: Props) {
  return (
    <button className={`button button-${variant}${className ? ` ${className}` : ""}`} {...rest} />
  );
}
