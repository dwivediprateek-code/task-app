/** R-004: the five places every new account starts with, in order, and their colours. */
export const defaultPlaces = [
  { name: "Computer", colour: "blue", isAnywhere: false },
  { name: "Calls", colour: "green", isAnywhere: false },
  { name: "Errands", colour: "yellow", isAnywhere: false },
  { name: "Home", colour: "coral", isAnywhere: false },
  { name: "Anywhere", colour: "lilac", isAnywhere: true },
] as const;
