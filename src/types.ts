import type { Timestamp } from 'firebase/firestore';

export type BurnMode = 'once' | 'timer_10s' | 'keep';
export type OutfitCategory = 'shirt' | 'tshirt' | 'jacket' | 'jeans' | 'shoes' | 'accessory';
export type OutfitSlot = 'top' | 'bottom' | 'shoes' | 'accessory';

export interface UserPrivate {
  uid: string;
  burnMode: BurnMode;
  soundEnabled: boolean;
  darkMode: boolean;
  cursorSparkles: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface UserPublic {
  uid: string;
  handle: string;
  friendCode: string;
  outfitName: string;
  avatarPixels: string[];
  ownedOutfitIds?: string[];
  equippedOutfitIds?: string[];
  nftMintCount: number;
  bpBalance: number;
  starterClaimed: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface Friendship {
  id: string;
  participants: [string, string];
  addedBy: string;
  createdAt: Timestamp;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  recipientId: string;
  kind: 'text' | 'nft_share' | 'voice' | 'interaction';
  text: string;
  burnMode: BurnMode;
  burned: boolean;
  revealedByRecipient: boolean;
  nftTitle?: string;
  nftHash?: string;
  nftPixels?: string[];
  voiceDataUrl?: string;
  voiceDurationSec?: number;
  interactionType?: string;
  createdAt: Timestamp;
  burnedAt?: Timestamp;
}

export type ActiveTab = 'chat' | 'outfits' | 'qr' | 'settings';
