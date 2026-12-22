export type ValidatedSessionContext = { sessionId: string; userId: string };

export function sessionContextFromBetterAuth(value: unknown): ValidatedSessionContext | null {
  if (typeof value !== 'object' || value === null) return null;

  const session = Reflect.get(value, 'session');
  const user = Reflect.get(value, 'user');
  if (typeof session !== 'object' || session === null || typeof user !== 'object' || user === null) return null;

  const sessionId = Reflect.get(session, 'id');
  const sessionUserId = Reflect.get(session, 'userId');
  const userId = Reflect.get(user, 'id');
  const deletedAt = Reflect.get(user, 'deletedAt');
  if (
    typeof sessionId !== 'string' ||
    sessionId.length === 0 ||
    typeof sessionUserId !== 'string' ||
    sessionUserId.length === 0 ||
    typeof userId !== 'string' ||
    userId.length === 0 ||
    sessionUserId !== userId ||
    (deletedAt !== undefined && deletedAt !== null)
  ) {
    return null;
  }

  return { sessionId, userId };
}
