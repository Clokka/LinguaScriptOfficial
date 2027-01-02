/** Pages that carry on where they stopped after making an account. Everyone else new goes to onboarding first. */
export const isGift = (next: string | null | undefined) => /^\/(gift|demo|pro-chameleon|try)\?/.test(next ?? "");
