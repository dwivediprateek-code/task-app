import { passwordMaximum, passwordMinimum } from "./account-details.ts";

/** The words a person reads. Kept in one place so both screens and tests say the same thing. */
export const messages = {
  signUpNotice: "Whoever runs this computer can read what you store here.",
  emailInvalid: "Enter an email address like name@example.com",
  emailUsed: "That email already has an account.",
  passwordLength: `Use ${passwordMinimum} to ${passwordMaximum} characters`,
  wrongDetails: "That email and password don't match.",
  saving: "Saving",
  notSaved: "Not saved",
  tryAgain: "Try again",
  unreachable: "Couldn't reach the server. Your details are still here.",
  stillSignedIn: "You're still signed in. Couldn't reach the server.",
  checking: "Checking your sign-in",
  somethingWrong: "Something went wrong. Try again.",
  tooLongNote: (remove: number) =>
    `Shorten the note by ${remove} ${remove === 1 ? "character" : "characters"}.`,
} as const;
