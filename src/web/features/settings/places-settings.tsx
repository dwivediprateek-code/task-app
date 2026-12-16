import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { messages } from "../../../shared/messages.ts";
import {
  colourLabel,
  colourWord,
  firstFreeColour,
  maxPlaces,
  type PlaceColour,
  placeColours,
  validatePlaceName,
} from "../../../shared/places.ts";
import { useConnection } from "../../data/connection.ts";
import { type PlaceItem, placeChanges } from "../../data/places.ts";
import { usePlaces } from "../../data/use-places.ts";
import { AskDialog } from "../../ui/ask-dialog.tsx";
import { Button } from "../../ui/button.tsx";
import { useDragOrder } from "./use-drag-order.ts";
import "./places-settings.css";

function placeErrorText(
  code: string,
  typedName: string,
  places: readonly PlaceItem[],
  excludeId?: string,
): string {
  if (code === "name_empty") return "Give the place a name.";
  if (code === "name_too_long") return "Use 20 characters or fewer.";
  if (code === "name_taken") {
    const trimmed = typedName.trim();
    const match = places.find(
      (p) => p.id !== excludeId && p.name.toLowerCase() === trimmed.toLowerCase(),
    );
    return `You already have a place called ${match ? match.name : trimmed}.`;
  }
  if (code === "colour_taken") return "Another place has just taken that colour. Choose another.";
  if (code === "anywhere_fixed") return "Anywhere can't be renamed or deleted.";
  if (code === "too_many") return "8 places is the most.";
  if (code === "not_found") return "That place has been deleted on another device.";
  return "Not saved. Try again.";
}

export function PlacesSettings({ accountId }: { accountId: string }) {
  const online = useConnection().online;
  const placesQuery = usePlaces(accountId);
  const places = placesQuery.data ?? [];

  const [openId, setOpenId] = useState<string | null>(null);
  // Read when a slow save comes back, so focus only returns to the row that is still open.
  const openIdRef = useRef<string | null>(null);
  openIdRef.current = openId;
  const [editName, setEditName] = useState("");
  const [editError, setEditError] = useState<string | null>(null);
  const [editFailed, setEditFailed] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);

  const [adding, setAdding] = useState(false);
  const [addName, setAddName] = useState("");
  const [addColour, setAddColour] = useState<PlaceColour>("pink");
  const [addError, setAddError] = useState<string | null>(null);
  const [addFailed, setAddFailed] = useState(false);
  const [savingAdd, setSavingAdd] = useState(false);

  const [notice, setNotice] = useState<string | null>(null);
  const [savingColour, setSavingColour] = useState(false);
  const [colourRetry, setColourRetry] = useState<{ placeId: string; colour: PlaceColour } | null>(
    null,
  );
  const [moving, setMoving] = useState(false);
  const [moveRetry, setMoveRetry] = useState<{
    place: PlaceItem;
    targetIndex: number;
    direction: "up" | "down" | "drag";
  } | null>(null);
  const [deletePrompt, setDeletePrompt] = useState<{ place: PlaceItem; count: number } | null>(
    null,
  );
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleteRetryPlace, setDeleteRetryPlace] = useState<PlaceItem | null>(null);

  const editInputRef = useRef<HTMLInputElement>(null);
  const addInputRef = useRef<HTMLInputElement>(null);
  const moveUpRef = useRef<HTMLButtonElement>(null);
  const moveDownRef = useRef<HTMLButtonElement>(null);
  const deleteBtnRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const rowRefs = useRef<Array<HTMLLIElement | null>>([]);
  rowRefs.current.length = places.length;

  const { drag, start: startDrag } = useDragOrder({
    listRef,
    rowRefs,
    disabled: moving,
    onDrop: (fromIndex, toIndex) => {
      const moved = places[fromIndex];
      if (!moved) return;
      void moveRow(moved, toIndex, "drag");
    },
  });

  useEffect(() => {
    if (openId) {
      const current = places.find((p) => p.id === openId);
      if (!current && placesQuery.data) {
        setOpenId(null);
      }
    }
  }, [openId, places, placesQuery.data]);

  function openRow(place: PlaceItem) {
    setAdding(false);
    setAddError(null);
    setAddFailed(false);
    setOpenId(place.id);
    setEditName(place.name);
    setEditError(null);
    setEditFailed(false);
    setColourRetry(null);
    setMoveRetry(null);
    setDeleteError(null);
    setDeleteRetryPlace(null);
    setNotice(null);
  }

  function closeRow() {
    setOpenId(null);
    setEditError(null);
    setEditFailed(false);
    setColourRetry(null);
    setMoveRetry(null);
    setDeleteError(null);
    setDeleteRetryPlace(null);
  }

  function startAdding() {
    const free = firstFreeColour(places.map((p) => p.colour));
    if (!free) return;
    closeRow();
    placeChanges.resetAddId();
    setAdding(true);
    setAddName("");
    setAddColour(free);
    setAddError(null);
    setAddFailed(false);
    setNotice(null);
    requestAnimationFrame(() => addInputRef.current?.focus());
  }

  function cancelAdding() {
    placeChanges.resetAddId();
    setAdding(false);
    setAddName("");
    setAddError(null);
    setAddFailed(false);
  }

  async function submitAdd() {
    if (!online && !addFailed) {
      document.getElementById("offline-line")?.focus();
      return;
    }
    if (savingAdd) return;
    const check = validatePlaceName(addName);
    if (!check.ok) {
      setAddError(placeErrorText(check.code, addName, places));
      setAddFailed(false);
      return;
    }
    const existing = places.find((p) => p.name.toLowerCase() === check.name.toLowerCase());
    if (existing) {
      setAddError(placeErrorText("name_taken", check.name, places));
      setAddFailed(false);
      return;
    }

    setSavingAdd(true);
    setAddError(null);
    setAddFailed(false);
    const answer = await placeChanges.add({ name: check.name, colour: addColour });
    setSavingAdd(false);
    if (answer.ok) {
      setAdding(false);
      setAddName("");
      return;
    }
    if (answer.status === 0 || answer.status >= 500) {
      setAddError("Not saved. Try again.");
      setAddFailed(true);
      return;
    }
    if (answer.code === "colour_taken" || answer.code === "too_many") {
      void placesQuery.refetch();
    }
    setAddError(placeErrorText(answer.code, addName, places));
  }

  async function submitRename(place: PlaceItem) {
    if (!online && !editFailed) {
      document.getElementById("offline-line")?.focus();
      return;
    }
    if (savingEdit) return;
    const check = validatePlaceName(editName);
    if (!check.ok) {
      setEditError(placeErrorText(check.code, editName, places, place.id));
      setEditFailed(false);
      return;
    }
    const duplicate = places.find(
      (p) => p.id !== place.id && p.name.toLowerCase() === check.name.toLowerCase(),
    );
    if (duplicate) {
      setEditError(placeErrorText("name_taken", check.name, places, place.id));
      setEditFailed(false);
      return;
    }

    setSavingEdit(true);
    setEditError(null);
    setEditFailed(false);
    const answer = await placeChanges.rename(place.id, check.name);
    setSavingEdit(false);
    if (answer.ok) {
      setOpenId(null);
      return;
    }
    if (answer.status === 0 || answer.status >= 500) {
      setEditError("Not saved. Try again.");
      setEditFailed(true);
      return;
    }
    if (answer.code === "not_found") {
      setNotice(placeErrorText("not_found", editName, places, place.id));
      setOpenId(null);
      void placesQuery.refetch();
      return;
    }
    if (answer.code === "name_taken") {
      void placesQuery.refetch();
    }
    setEditError(placeErrorText(answer.code, editName, places, place.id));
  }

  async function pickColour(placeId: string, colour: PlaceColour) {
    if (savingColour) return;
    setSavingColour(true);
    setColourRetry(null);
    setNotice(null);
    const answer = await placeChanges.recolour(placeId, colour);
    setSavingColour(false);
    if (answer.ok) {
      if (answer.data.swappedWith) {
        setNotice(
          `${answer.data.swappedWith.name} is now ${colourWord(answer.data.swappedWith.colour)}.`,
        );
      }
      return;
    }
    if (answer.code === "not_found") {
      setNotice("That place has been deleted on another device.");
      setOpenId(null);
      void placesQuery.refetch();
      return;
    }
    setColourRetry({ placeId, colour });
  }

  async function moveRow(place: PlaceItem, targetIndex: number, direction: "up" | "down" | "drag") {
    if (moving) return;
    setMoving(true);
    setMoveRetry(null);
    setNotice(null);
    const answer = await placeChanges.move(place.id, targetIndex);
    setMoving(false);
    if (answer.ok) {
      const landed = answer.data.findIndex((p) => p.id === place.id);
      if (landed !== -1) {
        setNotice(`${place.name} moved to position ${landed + 1} of ${answer.data.length}.`);
      }
      if ((direction === "up" || direction === "down") && openIdRef.current === place.id) {
        requestAnimationFrame(() => {
          if (openIdRef.current !== place.id) return;
          const preferred = direction === "up" ? moveUpRef.current : moveDownRef.current;
          const fallback = direction === "up" ? moveDownRef.current : moveUpRef.current;
          (preferred ?? fallback)?.focus();
        });
      }
      return;
    }
    if (answer.code === "not_found") {
      setNotice("That place has been deleted on another device.");
      setOpenId(null);
      void placesQuery.refetch();
      return;
    }
    setMoveRetry({ place, targetIndex, direction });
  }

  async function askDelete(place: PlaceItem) {
    if (deleting) return;
    setDeleting(true);
    setDeleteError(null);
    setDeleteRetryPlace(null);
    setNotice(null);
    const answer = await placeChanges.countTasks(place.id);
    setDeleting(false);
    if (answer.ok) {
      setDeletePrompt({ place, count: answer.data.count });
      return;
    }
    if (answer.code === "not_found") {
      setNotice("That place has been deleted on another device.");
      setOpenId(null);
      void placesQuery.refetch();
      return;
    }
    setDeleteError("Not saved. Try again.");
    setDeleteRetryPlace(place);
  }

  function keepPlace() {
    setDeletePrompt(null);
    setDeleteError(null);
    requestAnimationFrame(() => deleteBtnRef.current?.focus());
  }

  async function confirmDelete() {
    if (!deletePrompt || deleting) return;
    const { place } = deletePrompt;
    setDeleting(true);
    setDeleteError(null);
    const answer = await placeChanges.remove(place.id);
    setDeleting(false);
    if (answer.ok) {
      setDeletePrompt(null);
      setOpenId(null);
      const { moved } = answer.data;
      setNotice(
        moved === 0
          ? `${place.name} deleted.`
          : `${place.name} deleted. ${moved} ${moved === 1 ? "task" : "tasks"} moved to Anywhere.`,
      );
      return;
    }
    if (answer.code === "not_found") {
      setDeletePrompt(null);
      setOpenId(null);
      setNotice("That place has been deleted on another device.");
      void placesQuery.refetch();
      return;
    }
    setDeleteError("Not saved. Try again.");
  }

  const usedColours = new Set(places.map((p) => p.colour));
  const atLimit = places.length >= maxPlaces;
  if (!online && !placesQuery.data && placesQuery.isError) return null;

  return (
    <div className="places-settings">
      {placesQuery.isPending && !placesQuery.data ? (
        <p className="places-loading">Loading places…</p>
      ) : (
        <ul ref={listRef} className={`places-list${drag ? " places-list-dragging" : ""}`}>
          {places.map((place, index) => {
            const isOpen = openId === place.id;
            const isFirst = index === 0;
            const isLast = index === places.length - 1;
            const isDragged = drag?.fromIndex === index;
            const dropBefore = drag?.dropSlot === index;
            const dropAfter = isLast && drag?.dropSlot === places.length;
            return (
              <li
                ref={(el) => {
                  rowRefs.current[index] = el;
                }}
                className={`place-row${isDragged ? " place-row-dragging" : ""}${
                  dropBefore ? " place-row-drop-before" : ""
                }${dropAfter ? " place-row-drop-after" : ""}`}
                style={isDragged ? { transform: `translateY(${drag.offsetY}px)` } : undefined}
                key={place.id}
                data-place-id={place.id}
              >
                <div className="place-row-summary">
                  <button
                    type="button"
                    tabIndex={-1}
                    className="place-drag-handle"
                    aria-label={`Drag to reorder ${place.name}`}
                    aria-disabled={!online || undefined}
                    aria-describedby={!online ? "offline-line" : undefined}
                    onPointerDown={(event) => {
                      if (!online) {
                        event.preventDefault();
                        document.getElementById("offline-line")?.focus();
                        return;
                      }
                      // Close an open row first, so the drag measures the rows as they will be.
                      if (openId !== null) flushSync(closeRow);
                      startDrag(index, event);
                    }}
                  >
                    ⠿
                  </button>
                  <span className="place-swatch" data-colour={place.colour} aria-hidden="true" />
                  <span className="place-colour-word">{colourLabel(place.colour)}</span>
                  <span className="place-row-name">{place.name}</span>
                  <Button
                    type="button"
                    variant="quiet"
                    className="place-edit-toggle"
                    aria-expanded={isOpen}
                    aria-label={isOpen ? `Done editing ${place.name}` : `Edit ${place.name}`}
                    needsConnection={!online && !isOpen}
                    onClick={() => (isOpen ? closeRow() : openRow(place))}
                  >
                    {isOpen ? "Done" : "Edit"}
                  </Button>
                </div>

                {isOpen ? (
                  <div className="place-row-editor">
                    {place.isAnywhere ? (
                      <p className="place-anywhere-note">Anywhere can't be renamed or deleted.</p>
                    ) : (
                      <form
                        className="place-rename-form"
                        onSubmit={(event) => {
                          event.preventDefault();
                          void submitRename(place);
                        }}
                      >
                        <div className="field">
                          <label className="field-label" htmlFor={`place-name-${place.id}`}>
                            Name
                          </label>
                          <input
                            ref={editInputRef}
                            id={`place-name-${place.id}`}
                            className="field-input"
                            type="text"
                            value={editName}
                            readOnly={!online}
                            onChange={(event) => {
                              setEditName(event.target.value);
                              setEditError(null);
                              setEditFailed(false);
                            }}
                            onKeyDown={(event) => {
                              if (event.key === "Escape") {
                                event.preventDefault();
                                setEditName(place.name);
                                closeRow();
                              }
                            }}
                            aria-invalid={editError ? true : undefined}
                            aria-describedby={
                              editError ? `place-name-${place.id}-error` : undefined
                            }
                          />
                          {editError ? (
                            <p
                              className="field-error"
                              id={`place-name-${place.id}-error`}
                              role="alert"
                            >
                              {editError}
                            </p>
                          ) : null}
                        </div>
                        <div className="place-form-actions">
                          <Button
                            type="submit"
                            disabled={savingEdit}
                            needsConnection={!online && !editFailed}
                          >
                            {editFailed ? messages.tryAgain : "Save"}
                          </Button>
                          <Button
                            type="button"
                            variant="quiet"
                            onClick={() => {
                              setEditName(place.name);
                              closeRow();
                            }}
                          >
                            Cancel
                          </Button>
                        </div>
                      </form>
                    )}

                    <fieldset className="colour-picker">
                      <legend className="field-label">Colour</legend>
                      <div className="colour-grid">
                        {placeColours.map((colour) => {
                          const holder = places.find((p) => p.colour === colour);
                          const chosen = place.colour === colour;
                          return (
                            <button
                              key={colour}
                              type="button"
                              className="colour-choice"
                              data-colour={colour}
                              data-chosen={chosen ? "true" : undefined}
                              aria-pressed={chosen}
                              aria-disabled={!online || undefined}
                              aria-describedby={!online ? "offline-line" : undefined}
                              disabled={savingColour}
                              onClick={() => {
                                if (!online) {
                                  document.getElementById("offline-line")?.focus();
                                  return;
                                }
                                if (!chosen) void pickColour(place.id, colour);
                              }}
                            >
                              <span>{colourLabel(colour)}</span>
                              {holder ? (
                                <span className="colour-holder">({holder.name})</span>
                              ) : null}
                              {chosen ? <span aria-hidden="true"> ✓</span> : null}
                            </button>
                          );
                        })}
                      </div>
                      {colourRetry && colourRetry.placeId === place.id ? (
                        <div className="place-inline-error" role="alert">
                          <p className="field-error">Not saved. Try again.</p>
                          <Button
                            type="button"
                            variant="quiet"
                            onClick={() => void pickColour(colourRetry.placeId, colourRetry.colour)}
                          >
                            {messages.tryAgain}
                          </Button>
                        </div>
                      ) : null}
                    </fieldset>

                    {places.length > 1 || !place.isAnywhere ? (
                      <div className="place-row-controls">
                        {places.length > 1 && !isFirst ? (
                          <Button
                            ref={moveUpRef}
                            type="button"
                            variant="quiet"
                            aria-disabled={moving || undefined}
                            needsConnection={!online}
                            onClick={() => void moveRow(place, index - 1, "up")}
                          >
                            Move up
                          </Button>
                        ) : null}
                        {places.length > 1 && !isLast ? (
                          <Button
                            ref={moveDownRef}
                            type="button"
                            variant="quiet"
                            aria-disabled={moving || undefined}
                            needsConnection={!online}
                            onClick={() => void moveRow(place, index + 1, "down")}
                          >
                            Move down
                          </Button>
                        ) : null}
                        {!place.isAnywhere ? (
                          <Button
                            ref={deleteBtnRef}
                            type="button"
                            variant="quiet"
                            disabled={deleting}
                            needsConnection={!online}
                            onClick={() => void askDelete(place)}
                          >
                            Delete
                          </Button>
                        ) : null}
                      </div>
                    ) : null}

                    {deleteError && deleteRetryPlace?.id === place.id && !deletePrompt ? (
                      <div className="place-inline-error" role="alert">
                        <p className="field-error">{deleteError}</p>
                        <Button type="button" variant="quiet" onClick={() => void askDelete(place)}>
                          {messages.tryAgain}
                        </Button>
                      </div>
                    ) : null}

                    {moveRetry && moveRetry.place.id === place.id ? (
                      <div className="place-inline-error" role="alert">
                        <p className="field-error">Not saved. Try again.</p>
                        <Button
                          type="button"
                          variant="quiet"
                          onClick={() =>
                            void moveRow(
                              moveRetry.place,
                              moveRetry.targetIndex,
                              moveRetry.direction,
                            )
                          }
                        >
                          {messages.tryAgain}
                        </Button>
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      {notice ? (
        <p className="places-notice" role="status">
          {notice}
        </p>
      ) : null}

      {moveRetry && moveRetry.direction === "drag" ? (
        <div className="place-inline-error" role="alert">
          <p className="field-error">Not saved. Try again.</p>
          <Button
            type="button"
            variant="quiet"
            onClick={() => void moveRow(moveRetry.place, moveRetry.targetIndex, "drag")}
          >
            {messages.tryAgain}
          </Button>
        </div>
      ) : null}

      {adding ? (
        <form
          className="place-add-form"
          onSubmit={(event) => {
            event.preventDefault();
            void submitAdd();
          }}
        >
          <div className="field">
            <label className="field-label" htmlFor="new-place-name">
              Name
            </label>
            <input
              ref={addInputRef}
              id="new-place-name"
              className="field-input"
              type="text"
              value={addName}
              readOnly={!online}
              onChange={(event) => {
                setAddName(event.target.value);
                setAddError(null);
                setAddFailed(false);
              }}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  event.preventDefault();
                  cancelAdding();
                }
              }}
              aria-invalid={addError ? true : undefined}
              aria-describedby={addError ? "new-place-name-error" : undefined}
            />
            {addError ? (
              <p className="field-error" id="new-place-name-error" role="alert">
                {addError}
              </p>
            ) : null}
          </div>

          <fieldset className="colour-picker">
            <legend className="field-label">Colour</legend>
            <div className="colour-grid">
              {placeColours.map((colour) => {
                const holder = places.find((p) => p.colour === colour);
                const chosen = addColour === colour;
                const taken = usedColours.has(colour);
                return (
                  <button
                    key={colour}
                    type="button"
                    className="colour-choice"
                    data-colour={colour}
                    data-chosen={chosen ? "true" : undefined}
                    disabled={taken}
                    aria-pressed={chosen}
                    aria-disabled={!online || undefined}
                    aria-describedby={!online ? "offline-line" : undefined}
                    onClick={() => {
                      if (!online) {
                        document.getElementById("offline-line")?.focus();
                        return;
                      }
                      setAddColour(colour);
                      setAddError(null);
                    }}
                  >
                    <span>{colourLabel(colour)}</span>
                    {holder ? <span className="colour-holder">({holder.name})</span> : null}
                    {chosen ? <span aria-hidden="true"> ✓</span> : null}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div className="place-form-actions">
            <Button type="submit" disabled={savingAdd} needsConnection={!online && !addFailed}>
              {addFailed ? messages.tryAgain : "Save"}
            </Button>
            <Button type="button" variant="quiet" onClick={cancelAdding}>
              Cancel
            </Button>
          </div>
        </form>
      ) : atLimit ? (
        <p className="places-limit">8 places is the most.</p>
      ) : (
        <Button type="button" variant="quiet" needsConnection={!online} onClick={startAdding}>
          Add a place
        </Button>
      )}

      <AskDialog
        open={deletePrompt !== null}
        needsConnection={!online}
        title={deletePrompt ? `Delete ${deletePrompt.place.name}?` : ""}
        keepLabel="Keep it"
        discardLabel={deleteError ? messages.tryAgain : "Delete"}
        onKeep={keepPlace}
        onDiscard={() => void confirmDelete()}
      >
        {deletePrompt ? (
          <p>
            {deletePrompt.count === 0
              ? "It has no tasks."
              : deletePrompt.count === 1
                ? "Its 1 task will move to Anywhere."
                : `Its ${deletePrompt.count} tasks will move to Anywhere.`}
          </p>
        ) : null}
        {deleteError && deletePrompt ? (
          <p className="field-error" role="alert">
            {deleteError}
          </p>
        ) : null}
      </AskDialog>
    </div>
  );
}
