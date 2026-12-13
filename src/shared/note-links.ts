export type NoteRun =
  | { kind: "text"; text: string; at: number }
  | { kind: "link"; text: string; href: string; at: number };

// A web address runs until a space or a bracket. Trailing sentence punctuation stays as text.
const webAddress = /https?:\/\/[^\s<>"]+/giu;
const trailing = /[.,;:!?]+$/u;

/** AC-003.8: only http and https become links. Everything else stays plain text, in order. */
export function noteRuns(note: string): NoteRun[] {
  const runs: NoteRun[] = [];
  const text = (value: string, at: number): void => {
    if (value === "") return;
    const last = runs.at(-1);
    if (last?.kind === "text") last.text += value;
    else runs.push({ kind: "text", text: value, at });
  };
  let at = 0;
  for (const match of note.matchAll(webAddress)) {
    const start = match.index ?? 0;
    let address = match[0];
    let tail = "";
    const punctuation = trailing.exec(address);
    if (punctuation) {
      tail = punctuation[0];
      address = address.slice(0, -tail.length);
    }
    text(note.slice(at, start), at);
    runs.push({ kind: "link", text: address, href: address, at: start });
    text(tail, start + address.length);
    at = start + match[0].length;
  }
  text(note.slice(at), at);
  return runs;
}
