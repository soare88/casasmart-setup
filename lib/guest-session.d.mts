export const guestLifetimeSeconds: number
export const guestCookieName: string
export function createGuestSession(secret: string | undefined, now?: number): string
export function readGuestSession(token: string | undefined, secret: string | undefined, now?: number): string | null
export function isGuestUserId(value: unknown): boolean
