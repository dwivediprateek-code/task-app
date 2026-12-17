import type { RefObject } from "react";
import "./place-buttons.css";

export type PlaceOption = { id: string; name: string; colour: string };

/** The coloured place buttons, shared by the card and the place question. */
export function PlaceButtons({
  places,
  value,
  onChange,
  legend = "Place",
  name = "place",
  error,
  errorId = "place-error",
  firstInputRef,
  needsConnection = false,
}: {
  places: readonly PlaceOption[];
  value: string | null;
  onChange: (placeId: string) => void;
  legend?: string;
  name?: string;
  error?: string | undefined;
  errorId?: string;
  firstInputRef?: RefObject<HTMLInputElement | null>;
  needsConnection?: boolean;
}) {
  return (
    <fieldset className="place-field" aria-describedby={error ? errorId : undefined}>
      <legend className="field-label">{legend}</legend>
      <div className="place-list">
        {places.map((place, index) => (
          <label
            className="place-button"
            key={place.id}
            data-colour={place.colour}
            data-chosen={value === place.id ? "true" : undefined}
          >
            <input
              ref={(element) => {
                if (index === 0 && firstInputRef) firstInputRef.current = element;
              }}
              type="radio"
              name={name}
              value={place.id}
              checked={value === place.id}
              aria-invalid={error ? true : undefined}
              aria-disabled={needsConnection || undefined}
              aria-describedby={needsConnection ? "offline-line" : undefined}
              onClick={(event) => {
                if (needsConnection) {
                  event.preventDefault();
                  document.getElementById("offline-line")?.focus();
                }
              }}
              onChange={() => {
                if (!needsConnection) onChange(place.id);
              }}
            />
            <span className="place-name">{place.name}</span>
            {value === place.id ? (
              <span className="place-tick" aria-hidden="true">
                <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                  <path d="M6 12.5l4 4L18 8" />
                </svg>
              </span>
            ) : null}
          </label>
        ))}
      </div>
      {error ? (
        <p className="field-error" id={errorId} role="alert">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
