import { sorting } from "../../data/sorting.ts";

/** AC-011.5: Who, as a two-part switch over two ordinary radio buttons. */
export function WhoSwitch({ mode }: { mode: "me" | "someone" }) {
  return (
    <fieldset className="sort-who">
      <legend className="field-label">Who</legend>
      <div className="segmented">
        <label className="segmented-option">
          <input
            type="radio"
            name="who"
            value="me"
            checked={mode === "me"}
            onChange={() => sorting.setMode("me")}
          />
          <span>Me</span>
        </label>
        <label className="segmented-option">
          <input
            type="radio"
            name="who"
            value="someone"
            checked={mode === "someone"}
            onChange={() => sorting.setMode("someone")}
          />
          <span>Someone else</span>
        </label>
      </div>
    </fieldset>
  );
}
