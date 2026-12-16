import { passwordMaximum, passwordMinimum } from "./account-details.ts";

const minutesText = (minutes: number) => `${minutes} ${minutes === 1 ? "minute" : "minutes"}`;

/** The words a person reads. Kept in one place so both screens and tests say the same thing. */
export const messages = {
  signUpNotice: "Whoever runs this computer can read what you store here.",
  emailInvalid: "Enter an email address like name@example.com",
  emailUsed: "That email already has an account.",
  passwordLength: `Use ${passwordMinimum} to ${passwordMaximum} characters`,
  wrongDetails: "That email and password don't match.",
  saving: "Saving",
  notSaved: "Not saved",
  thoughtsWaiting: (count: number) =>
    count === 1 ? "1 thought waiting to send" : `${count} thoughts waiting to send`,
  thoughtsNotSaved: (count: number) =>
    count === 1 ? "1 thought not saved" : `${count} thoughts not saved`,
  browserCannotKeep:
    "This browser can't keep unsent thoughts. Keep the app open until they're sent.",
  thoughtsWaitingNotice: (count: number) =>
    count === 1
      ? "1 thought is waiting. Sign in to the same account to send it. Signing in to another account discards it."
      : `${count} thoughts are waiting. Sign in to the same account to send them. Signing in to another account discards them.`,
  offlineSignIn: "You're offline. Connect to sign in.",
  updateReady: "A new version is ready",
  homeScreenTitle: "Add to Home Screen",
  homeScreenIphone: "Tap Share, then Add to Home Screen",
  homeScreenAndroid: "Tap ⋮, then Add to Home screen, then Install",
  homeScreenComputer: "Chrome and Edge on a computer can install it from the address bar",
  homeScreenUsing: "You're using the Home Screen app",
  offlineAsOf: (when: string | null) =>
    when
      ? `Offline. As of ${when}. You can still catch thoughts.`
      : "Offline. You can still catch thoughts.",
  notSavedOnDevice: "Not saved on this device yet. Connect to open it.",
  sortingNeedsConnection: "Sorting needs a connection.",
  weeklyResetNeedsConnection: "The weekly reset needs a connection.",
  tryAgain: "Try again",
  unreachable: "Couldn't reach the server. Your details are still here.",
  stillSignedIn: "You're still signed in. Couldn't reach the server.",
  checking: "Checking your sign-in",
  somethingWrong: "Something went wrong. Try again.",
  tooLongNote: (remove: number) =>
    `Shorten the note by ${remove} ${remove === 1 ? "character" : "characters"}.`,
  wordsMissing: "Write the first step.",
  wordsTooLong: (remove: number) =>
    `Shorten the first step by ${remove} ${remove === 1 ? "character" : "characters"}.`,
  placeMissing: "Choose a place.",
  noteOriginalTooLong: "The note is too long to keep the original words.",
  useOriginalWords: "Use the original words",
  projectNameMissing: "Write a project name.",
  projectNameTooLong: (remove: number) =>
    `Shorten the name by ${remove} ${remove === 1 ? "character" : "characters"}.`,
  doneWhenTooLong: (remove: number) =>
    `Shorten "Done when" by ${remove} ${remove === 1 ? "character" : "characters"}.`,
  signInPaused: (minutes: number) =>
    `Too many tries for this email. Try again in ${minutesText(minutes)}.`,
  changePaused: (minutes: number) => `Too many tries. Try again in ${minutesText(minutes)}.`,
  passwordHelp: "Forgot your password? Ask whoever runs this app for a reset link.",
  passwordChanged: "Password changed. Your other devices are signed out.",
  currentPasswordWrong: "That isn't your current password.",
  changeUnconfirmed:
    "Couldn't confirm the change. Your password may already have changed, so try the new one as your current password.",
  linkEnded: "This link no longer works. Ask whoever runs this app for a new one.",
  linkUnconfirmed: "Couldn't confirm it. Your new password may already be set.",
} as const;
