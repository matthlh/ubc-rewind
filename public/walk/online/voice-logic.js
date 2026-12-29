// Whether you have said yes to hearing people. choice: true, false, or null for someone who has not chosen yet.
// how: how voice connects in this lobby, 'direct' or 'relay', or nothing.
// Connecting directly lets people find your network address, so that waits for a yes. Through a relay nobody can, so it
// only stops for a no.
export const wants = (choice, how) => choice ?? how !== 'direct'
// Whether to ask now.
export const asks = (choice, how) => how === 'direct' && choice === null
