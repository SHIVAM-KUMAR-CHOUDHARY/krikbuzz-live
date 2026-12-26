const day = 24 * 60 * 60 * 1000;
export const muteMs = 30 * 60 * 1000;

export function chatStatus(state = {}, now = Date.now()) {
  const remaining = Math.max(0, (state.until || 0) - now);
  const count = (state.flags || []).filter(at => at > now - day).length;
  const message = remaining ? "Chat suspended for repeated abuse." :
    count === 2 ? "Final warning. One more violation within the 24-hour window will suspend your chat for 30 minutes." :
    count === 1 ? "Warning 1 of 2. Keep chat respectful. Three violations in 24 hours will suspend your chat for 30 minutes." : "";
  return { message, remaining, count };
}

export function strike(state = {}, now = Date.now()) {
  if (state.until > now) return state;
  const flags = [...(state.flags || []).filter(at => at > now - day), now];
  return flags.length >= 3 ? { flags: [], until: now + muteMs } : { flags };
}

// Compare-and-set on the account keeps concurrent warnings from overwriting each other.
export async function registerViolation(users, user) {
  for (;;) {
    const now = Date.now();
    if (user.chatPolicy?.until > now) return chatStatus(user.chatPolicy, now);
    const next = strike(user.chatPolicy, now);
    const result = await users.updateOne(
      { _id: user._id, chatPolicy: user.chatPolicy ?? null },
      { $set: { chatPolicy: next } },
    );
    if (result.matchedCount) return chatStatus(next, now);
    user = await users.findOne({ _id: user._id }, { projection: { chatPolicy: 1 } });
    if (!user) throw Error("Missing account");
  }
}
