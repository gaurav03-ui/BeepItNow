import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  increment,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  composeAvatarPixels,
  DEFAULT_EQUIPPED_OUTFITS,
  DEFAULT_OWNED_OUTFITS,
  OUTFIT_SHOP_ITEMS,
} from './outfits';
import type { BurnMode, ChatMessage, UserPrivate, UserPublic } from '../types';

export function getPairId(uidA: string, uidB: string): { pairId: string; participants: [string, string] } {
  const sorted: [string, string] = uidA < uidB ? [uidA, uidB] : [uidB, uidA];
  return {
    pairId: `${sorted[0]}_${sorted[1]}`,
    participants: sorted,
  };
}

function generateFriendCode(uid: string): string {
  const clean = uid.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  const prefix = (clean.slice(0, 4) || 'BEEP').padEnd(4, 'X');
  const suffix = Math.random().toString(36).replace(/[^a-z0-9]/gi, '').toUpperCase().slice(0, 4).padEnd(4, '9');
  return `BP-${prefix}-${suffix}`;
}

function sanitizeHandle(raw: string): string {
  const cleaned = raw.trim().replace(/\s+/g, ' ').slice(0, 24);
  return cleaned.length >= 2 ? cleaned : 'Pixel Friend';
}

export async function ensureUserInitialized(user: User): Promise<void> {
  const uid = user.uid;
  const privRef = doc(db, 'usersPrivate', uid);
  const pubRef = doc(db, 'usersPublic', uid);

  let privSnap;
  let pubSnap;
  try {
    [privSnap, pubSnap] = await Promise.all([getDoc(privRef), getDoc(pubRef)]);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `usersPublic/${uid}`);
  }

  const email = (user.email || 'agent@beep.local').slice(0, 254);

  if (!privSnap.exists()) {
    try {
      await setDoc(privRef, {
        uid,
        email,
        burnMode: 'once',
        soundEnabled: true,
        darkMode: false,
        cursorSparkles: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `usersPrivate/${uid}`);
    }
  }

  let friendCode = '';
  const handle = sanitizeHandle(user.displayName || 'Pixel Friend');

  if (!pubSnap.exists()) {
    friendCode = generateFriendCode(uid);
    const starterPixels = composeAvatarPixels(DEFAULT_EQUIPPED_OUTFITS);
    const batch = writeBatch(db);
    batch.set(pubRef, {
      uid,
      handle,
      friendCode,
      outfitName: 'Starter Fit',
      avatarPixels: starterPixels,
      ownedOutfitIds: DEFAULT_OWNED_OUTFITS,
      equippedOutfitIds: DEFAULT_EQUIPPED_OUTFITS,
      nftMintCount: 0,
      bpBalance: 50,
      starterClaimed: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'friendCodes', friendCode), {
      uid,
      handle,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `usersPublic/${uid}`);
    }
  } else {
    const existingPub = pubSnap.data() as UserPublic;
    friendCode = existingPub.friendCode;

    if (!existingPub.ownedOutfitIds || !existingPub.equippedOutfitIds) {
      try {
        await updateDoc(pubRef, {
          ownedOutfitIds: DEFAULT_OWNED_OUTFITS,
          equippedOutfitIds: DEFAULT_EQUIPPED_OUTFITS,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `usersPublic/${uid}`);
      }
    }

    const fcRef = doc(db, 'friendCodes', friendCode);
    try {
      const fcSnap = await getDoc(fcRef);
      if (!fcSnap.exists()) {
        await setDoc(fcRef, {
          uid,
          handle: existingPub.handle,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `friendCodes/${friendCode}`);
    }
  }
}

export async function updateUserSettings(
  uid: string,
  patch: Partial<Pick<UserPrivate, 'burnMode' | 'soundEnabled' | 'darkMode' | 'cursorSparkles'>>
): Promise<void> {
  const path = `usersPrivate/${uid}`;
  try {
    await updateDoc(doc(db, 'usersPrivate', uid), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function awardChatTokens(uid: string, amount: number): Promise<void> {
  if (amount <= 0) return;
  const path = `usersPublic/${uid}`;
  try {
    await updateDoc(doc(db, 'usersPublic', uid), {
      bpBalance: increment(amount),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function buyOutfitItem(
  profile: UserPublic,
  itemId: string
): Promise<{ nextBalance: number; nextOwned: string[]; nextEquipped: string[]; nextPixels: string[] }> {
  const item = OUTFIT_SHOP_ITEMS.find((i) => i.id === itemId);
  if (!item) throw new Error('Outfit item not found.');

  const owned = profile.ownedOutfitIds || DEFAULT_OWNED_OUTFITS;
  if (owned.includes(itemId)) {
    throw new Error('You already own this item.');
  }
  if (profile.bpBalance < item.price) {
    throw new Error(`Need ${item.price - profile.bpBalance} more tokens! Chat with friends to earn 100 tokens/hr.`);
  }

  const nextBalance = profile.bpBalance - item.price;
  const nextOwned = [...owned, itemId];
  const curEquipped = profile.equippedOutfitIds || DEFAULT_EQUIPPED_OUTFITS;
  // Replace existing item in same slot
  const nextEquipped = [
    ...curEquipped.filter((id) => {
      const existingItem = OUTFIT_SHOP_ITEMS.find((x) => x.id === id);
      return existingItem?.slot !== item.slot;
    }),
    itemId,
  ];
  const nextPixels = composeAvatarPixels(nextEquipped);

  const path = `usersPublic/${profile.uid}`;
  try {
    await updateDoc(doc(db, 'usersPublic', profile.uid), {
      bpBalance: nextBalance,
      ownedOutfitIds: nextOwned,
      equippedOutfitIds: nextEquipped,
      avatarPixels: nextPixels,
      outfitName: item.name.slice(0, 32),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }

  return { nextBalance, nextOwned, nextEquipped, nextPixels };
}

export async function equipOutfitItem(profile: UserPublic, itemId: string): Promise<string[]> {
  const item = OUTFIT_SHOP_ITEMS.find((i) => i.id === itemId);
  if (!item) throw new Error('Outfit item not found.');
  const curEquipped = profile.equippedOutfitIds || DEFAULT_EQUIPPED_OUTFITS;
  const alreadyWearing = curEquipped.includes(itemId);

  let nextEquipped: string[];
  if (alreadyWearing && item.slot === 'accessory') {
    // Allow taking off an accessory
    nextEquipped = curEquipped.filter((id) => id !== itemId);
  } else {
    nextEquipped = [
      ...curEquipped.filter((id) => {
        const existingItem = OUTFIT_SHOP_ITEMS.find((x) => x.id === id);
        return existingItem?.slot !== item.slot;
      }),
      itemId,
    ];
  }

  const nextPixels = composeAvatarPixels(nextEquipped);
  const path = `usersPublic/${profile.uid}`;
  try {
    await updateDoc(doc(db, 'usersPublic', profile.uid), {
      equippedOutfitIds: nextEquipped,
      avatarPixels: nextPixels,
      outfitName: item.name.slice(0, 32),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
  return nextPixels;
}

export async function updateAvatarOutfit(
  uid: string,
  outfitName: string,
  avatarPixels: string[]
): Promise<void> {
  const cleanName = outfitName.trim().slice(0, 32) || 'Custom Fit';
  const normalizedPixels = avatarPixels.slice(0, 256);
  while (normalizedPixels.length < 256) normalizedPixels.push('');
  const path = `usersPublic/${uid}`;
  try {
    await updateDoc(doc(db, 'usersPublic', uid), {
      outfitName: cleanName,
      avatarPixels: normalizedPixels,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateUserHandle(
  uid: string,
  friendCode: string,
  newHandle: string
): Promise<void> {
  const clean = sanitizeHandle(newHandle);
  const batch = writeBatch(db);
  batch.update(doc(db, 'usersPublic', uid), {
    handle: clean,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'friendCodes', friendCode), {
    handle: clean,
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `usersPublic/${uid}`);
  }
}

export function extractFriendCode(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) return '';
  const match = trimmed.match(/BP-[A-Z0-9]{4}-[A-Z0-9]{4}/i);
  if (match) {
    return match[0].toUpperCase();
  }
  try {
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      const url = new URL(trimmed);
      const param = url.searchParams.get('add');
      if (param) return param.trim().toUpperCase();
    }
  } catch {
    // ignore URL parse error
  }
  if (trimmed.toLowerCase().startsWith('beep://add/')) {
    return trimmed.slice('beep://add/'.length).trim().toUpperCase();
  }
  return trimmed.toUpperCase().replace(/[^A-Z0-9\-]/g, '');
}

export async function addFriendByCode(
  myUid: string,
  rawCode: string
): Promise<{ friendUid: string; handle: string; profile: UserPublic | null }> {
  const code = extractFriendCode(rawCode);
  if (!code || code.length < 6) {
    throw new Error('Could not read a valid BEEP friend code (example: BP-XXXX-XXXX).');
  }

  let codeSnap;
  try {
    codeSnap = await getDoc(doc(db, 'friendCodes', code));
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `friendCodes/${code}`);
  }

  if (!codeSnap.exists()) {
    throw new Error(`No BEEP friend found for code "${code}". Ask them to open BEEP first!`);
  }

  const target = codeSnap.data() as { uid: string; handle: string };
  if (target.uid === myUid) {
    throw new Error('That is your own QR code! Scan a friend’s code instead.');
  }

  const { pairId, participants } = getPairId(myUid, target.uid);
  const friendRef = doc(db, 'friendships', pairId);
  const chatRef = doc(db, 'chats', pairId);

  let existingFriend;
  let targetPubSnap;
  try {
    [existingFriend, targetPubSnap] = await Promise.all([
      getDoc(friendRef),
      getDoc(doc(db, 'usersPublic', target.uid)),
    ]);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `friendships/${pairId}`);
  }

  if (!existingFriend.exists()) {
    const batch = writeBatch(db);
    batch.set(friendRef, {
      participants,
      addedBy: myUid,
      createdAt: serverTimestamp(),
    });
    batch.set(chatRef, {
      participants,
      lastActivityAt: serverTimestamp(),
      createdAt: serverTimestamp(),
    });
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `friendships/${pairId}`);
    }
  } else {
    try {
      const chatSnap = await getDoc(chatRef);
      if (!chatSnap.exists()) {
        await setDoc(chatRef, {
          participants,
          lastActivityAt: serverTimestamp(),
          createdAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `chats/${pairId}`);
    }
  }

  return {
    friendUid: target.uid,
    handle: target.handle,
    profile: targetPubSnap.exists() ? (targetPubSnap.data() as UserPublic) : null,
  };
}

export async function sendChatMessage(params: {
  chatId: string;
  senderId: string;
  recipientId: string;
  text: string;
  burnMode: BurnMode;
  kind?: ChatMessage['kind'];
  nftTitle?: string;
  nftHash?: string;
  nftPixels?: string[];
  voiceDataUrl?: string;
  voiceDurationSec?: number;
  interactionType?: string;
}): Promise<void> {
  const cleanText = params.text.trim().slice(0, 500);
  if (!cleanText) return;

  const msgRef = doc(collection(db, 'chats', params.chatId, 'messages'));
  const payload: Record<string, unknown> = {
    senderId: params.senderId,
    recipientId: params.recipientId,
    kind: params.kind || 'text',
    text: cleanText,
    burnMode: params.burnMode,
    burned: false,
    revealedByRecipient: false,
    createdAt: serverTimestamp(),
  };

  if (params.nftTitle) payload.nftTitle = params.nftTitle.slice(0, 40);
  if (params.nftHash) payload.nftHash = params.nftHash.slice(0, 32);
  if (params.nftPixels && params.nftPixels.length === 256) payload.nftPixels = params.nftPixels;
  if (params.voiceDataUrl) {
    if (params.voiceDataUrl.length > 220000) {
      throw new Error('Voice note is too long! Try recording a shorter clip (under 15s).');
    }
    payload.voiceDataUrl = params.voiceDataUrl;
  }
  if (typeof params.voiceDurationSec === 'number') {
    payload.voiceDurationSec = Math.max(1, Math.min(30, Math.round(params.voiceDurationSec)));
  }
  if (params.interactionType) {
    payload.interactionType = params.interactionType.slice(0, 24);
  }

  const batch = writeBatch(db);
  batch.set(msgRef, payload);
  batch.update(doc(db, 'chats', params.chatId), {
    lastActivityAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `chats/${params.chatId}/messages`);
  }
}

export async function burnEspionageMessage(
  chatId: string,
  messageId: string,
  isRecipient: boolean,
  hasVoice = false
): Promise<void> {
  const msgRef = doc(db, 'chats', chatId, 'messages', messageId);
  const path = `chats/${chatId}/messages/${messageId}`;
  const patch: Record<string, unknown> = {
    burned: true,
    text: '[SIGNAL BURNED]',
    burnedAt: serverTimestamp(),
  };
  if (isRecipient) {
    patch.revealedByRecipient = true;
  }
  if (hasVoice) {
    patch.voiceDataUrl = '';
  }

  try {
    await updateDoc(msgRef, patch);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function purgeBurnedMessage(chatId: string, messageId: string): Promise<void> {
  const path = `chats/${chatId}/messages/${messageId}`;
  try {
    await deleteDoc(doc(db, 'chats', chatId, 'messages', messageId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export type { ChatMessage };
