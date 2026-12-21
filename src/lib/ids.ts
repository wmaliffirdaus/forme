/** Ids are made on the device so a row can be saved offline and uploaded later. */
export function newId(): string {
  return crypto.randomUUID();
}

export function nowIso(): string {
  return new Date().toISOString();
}
