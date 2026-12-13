# BEEP Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **PII Isolation**: User email and private settings in `/usersPrivate/{uid}` are readable and writable strictly by `uid == request.auth.uid`. Public profiles (`/usersPublic/{uid}`) never store email or PII.
2. **Deterministic Friendships**: A friendship document ID MUST equal `minUid + '_' + maxUid` with sorted `participants` of size 2 (`participants[0] < participants[1]`), preventing duplicate or spoofed friendships.
3. **Master Gate on Chat Messages**: Messages under `/chats/{chatId}/messages/{messageId}` can only be read or created by current participants of `/chats/{chatId}` (which requires an active `/friendships/{chatId}`).
4. **Espionage Burn Integrity & Terminal Locking**: Once a message has `burned == true`, no subsequent update can alter its state or resurrect its plaintext. Only the recipient can reveal/burn an unburned message, and `burnedAt` must equal `request.time`.
5. **Atomic Item Trade Swaps**: A user cannot delete or transfer an item from a friend's backpack unless `existing().lockedTradeId` references a `'pending'` trade where `request.auth.uid == trade.toUid`, `itemId in trade.offeredItemIds`, and `getAfter()` proves the trade transitioned atomically to `'accepted'`.
6. **Strict Timestamp & Size Enforcement**: All strings have explicit `.size()` bounds, all IDs match `^[a-zA-Z0-9_\-]+$`, and `createdAt`/`updatedAt` must equal `request.time`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Shadow Field Injection on Profile**: Create `/usersPublic/{uid}` with extra field `isAdmin: true` -> Rejected by `hasOnly(...)`.
2. **Identity Spoofing on Private Settings**: Write `/usersPrivate/{victimUid}` as attacker -> Rejected by `uid == request.auth.uid`.
3. **Email Spoofing (Unverified Token)**: Attempt write with `email_verified: false` -> Rejected by `isVerified()`.
4. **Resource Poisoning via Oversized ID**: Access `/usersPublic/{1500_char_id}` -> Rejected by `isValidId()`.
5. **Oversized Message Text**: Create message with 2,000 character `text` -> Rejected by `text.size() <= 500`.
6. **Resurrecting a Burned Espionage Message**: Update a message where `existing().burned == true` back to `burned: false` -> Rejected by terminal state lock.
7. **Unauthorized Chat Read**: Read `/chats/{chatId}/messages/{msgId}` when not in `participants` -> Rejected by Master Gate.
8. **Blanket Query Scraping on Trades**: List `/trades` without filtering by `request.auth.uid in participants` -> Rejected by `allow list`.
9. **Theft via Direct Backpack Delete**: Attacker deletes victim's item from `/usersPublic/{victim}/backpack/{item}` without an atomic accepted trade -> Rejected by `getAfter` trade guard.
10. **Fake Trade Acceptance by Sender**: Sender updates own pending trade to `status: 'accepted'` -> Rejected because only `toUid` can accept.
11. **Timestamp Backdating**: Create item with client-forged `createdAt` in the past -> Rejected by `incoming().createdAt == request.time`.
12. **Value Poisoning on Avatar Matrix**: Write `avatarPixels` of length 999 or non-string element -> Rejected by `avatarPixels.size() == 256` and element type guard.
