import type { ReactNode } from "react";
import { useState } from "react";
import { Button } from "./button.tsx";
import { TextField } from "./field.tsx";

type Props = {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: "current-password" | "new-password";
  error?: string;
  hint?: ReactNode;
  readOnly?: boolean;
};

/** Both password boxes offer "Show", and pasting and password managers work as usual. */
export function PasswordField({
  id,
  label,
  value,
  onChange,
  autoComplete,
  error,
  hint,
  readOnly = false,
}: Props) {
  const [shown, setShown] = useState(false);
  return (
    <TextField
      id={id}
      label={label}
      value={value}
      onChange={onChange}
      type={shown ? "text" : "password"}
      autoComplete={autoComplete}
      readOnly={readOnly}
      {...(error ? { error } : {})}
      {...(hint ? { hint } : {})}
      trailing={
        <Button type="button" variant="quiet" aria-pressed={shown} onClick={() => setShown(!shown)}>
          {shown ? "Hide" : "Show"}
        </Button>
      }
    />
  );
}
