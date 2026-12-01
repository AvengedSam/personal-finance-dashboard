export type StatementErrorCode =
  | "unknown-format"
  | "no-header"
  | "no-rows"
  | "needs-password"
  | "wrong-password"
  | "scanned-pdf"
  | "damaged-pdf";

/** A problem with the file the user can act on. The message is written for them. */
export class StatementError extends Error {
  constructor(message: string, readonly code: StatementErrorCode) {
    super(message);
    this.name = "StatementError";
  }
}
