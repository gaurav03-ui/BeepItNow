import type { OutfitCategory, OutfitSlot } from '../types';

export interface OutfitShopItem {
  id: string;
  name: string;
  category: OutfitCategory;
  slot: OutfitSlot;
  price: number;
  description: string;
  pixels: string[];
}

export const PIXEL_PALETTE: string[] = [
  '', // Transparent eraser
  '#0F380F', // Deep LCD Black-Green
  '#306230', // Dark LCD Olive
  '#8BAC0F', // Classic LCD Mid Green
  '#9BBC0F', // Classic LCD Bright Lime
  '#5CFF47', // Phosphor Neon Green
  '#FF2E93', // 90s Hot Pink
  '#FF85C0', // Bubblegum Pink
  '#FFFFFF', // Crisp White
  '#1B1F29', // Charcoal Black
  '#FFD60A', // Gold Coin
  '#38BDF8', // Cyan CRT
  '#A855F7', // Amethyst
  '#FB7185', // Coral Berry
  '#FDBA74', // Peach Skin
  '#94A3B8', // Steel Silver
];

function compileLayer(rows: string[], map: Record<string, string>): string[] {
  const out: string[] = [];
  for (let r = 0; r < 16; r++) {
    const row = rows[r] || '................';
    for (let c = 0; c < 16; c++) {
      const ch = row[c] || '.';
      out.push(map[ch] ?? '');
    }
  }
  return out;
}

// Base 16x16 cozy character body (head, face, arms, legs)
export const BASE_BODY_PIXELS: string[] = compileLayer(
  [
    '................',
    '................',
    '.....KKKKKK.....',
    '....KKKKKKKK....',
    '....KSSSSSSK....',
    '....KSKSSKSK....',
    '....KSSSSSSK....',
    '.....KKKKKK.....',
    '....KSSSSSSK....',
    '...KSSSSSSSSK...',
    '...KSKSSSSKSK...',
    '....KKKKKKKK....',
    '.....KSSSSK.....',
    '.....KS..SK.....',
    '.....KK..KK.....',
    '................',
  ],
  {
    '.': '',
    K: '#1B1F29',
    S: '#FDBA74',
  }
);

export const OUTFIT_SHOP_ITEMS: OutfitShopItem[] = [
  // T-SHIRTS
  {
    id: 'tshirt_lime_basic',
    name: 'Retro Lime Tee',
    category: 'tshirt',
    slot: 'top',
    price: 0,
    description: 'Cozy starter LCD green t-shirt.',
    pixels: compileLayer(
      [
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '....GGGGGGGG....',
        '...GGGGGGGGGG...',
        '...GG.GGGG.GG...',
        '......GGGG......',
        '................',
        '................',
        '................',
        '................',
      ],
      { '.': '', G: '#8BAC0F' }
    ),
  },
  {
    id: 'tshirt_pink_beep',
    name: 'BEEP Pink Tee',
    category: 'tshirt',
    slot: 'top',
    price: 500,
    description: 'Signature 90s hot pink pocket tee.',
    pixels: compileLayer(
      [
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '....PPPPPPPP....',
        '...PPPPWWPPPP...',
        '...PP.PPPP.PP...',
        '......PPPP......',
        '................',
        '................',
        '................',
        '................',
      ],
      { '.': '', P: '#FF2E93', W: '#FFFFFF' }
    ),
  },
  {
    id: 'tshirt_striped_skate',
    name: 'Striped Skate Tee',
    category: 'tshirt',
    slot: 'top',
    price: 560,
    description: 'Cyan and white 1995 arcade stripes.',
    pixels: compileLayer(
      [
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '....CCCCCCCC....',
        '...WWWWWWWWWW...',
        '...CC.CCCC.CC...',
        '......WWWW......',
        '................',
        '................',
        '................',
        '................',
      ],
      { '.': '', C: '#38BDF8', W: '#FFFFFF' }
    ),
  },

  // SHIRTS
  {
    id: 'shirt_sky_polo',
    name: 'Sky Collar Shirt',
    category: 'shirt',
    slot: 'top',
    price: 620,
    description: 'Crisp collared shirt with white buttons.',
    pixels: compileLayer(
      [
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '....BWWBBWWB....',
        '...BBBWBBBBBB...',
        '...BB.BWWB.BB...',
        '......BBBB......',
        '................',
        '................',
        '................',
        '................',
      ],
      { '.': '', B: '#38BDF8', W: '#FFFFFF' }
    ),
  },
  {
    id: 'shirt_plaid_cozy',
    name: 'Cozy Plaid Shirt',
    category: 'shirt',
    slot: 'top',
    price: 700,
    description: 'Warm coral-and-charcoal flannel shirt.',
    pixels: compileLayer(
      [
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '....RKRKKRKR....',
        '...KRKRRRRKRK...',
        '...RK.RKKR.KR...',
        '......KRKK......',
        '................',
        '................',
        '................',
        '................',
      ],
      { '.': '', R: '#FB7185', K: '#306230' }
    ),
  },

  // JACKETS
  {
    id: 'jacket_pink_bomber',
    name: '90s Pink Bomber',
    category: 'jacket',
    slot: 'top',
    price: 950,
    description: 'Classic varsity bomber with white trim.',
    pixels: compileLayer(
      [
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '....PPWWWWPP....',
        '...PPPWKKWPPP...',
        '...PPPWKKWPPP...',
        '...WWPPPPPPWW...',
        '................',
        '................',
        '................',
        '................',
      ],
      { '.': '', P: '#FF2E93', W: '#FFFFFF', K: '#1B1F29' }
    ),
  },
  {
    id: 'jacket_denim_street',
    name: 'Denim Jacket',
    category: 'jacket',
    slot: 'top',
    price: 1100,
    description: 'Washed retro denim with gold buttons.',
    pixels: compileLayer(
      [
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '....DDYWWYDD....',
        '...DDDDWWDDDD...',
        '...DDDYDDYDDD...',
        '...DDDDDDDDDD...',
        '................',
        '................',
        '................',
        '................',
      ],
      { '.': '', D: '#2563EB', W: '#FFFFFF', Y: '#FFD60A' }
    ),
  },
  {
    id: 'jacket_cyber_hoodie',
    name: 'Neon Tech Jacket',
    category: 'jacket',
    slot: 'top',
    price: 1300,
    description: 'Dark charcoal shell with phosphor stripes.',
    pixels: compileLayer(
      [
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '....KKGGGGKK....',
        '...KKGKKKKGKK...',
        '...KKGKKKKGKK...',
        '...GGKKKKKKGG...',
        '................',
        '................',
        '................',
        '................',
      ],
      { '.': '', K: '#1B1F29', G: '#5CFF47' }
    ),
  },

  // JEANS
  {
    id: 'jeans_blue',
    name: 'Classic Blue Jeans',
    category: 'jeans',
    slot: 'bottom',
    price: 0,
    description: 'Everyday 90s straight-fit blue denim.',
    pixels: compileLayer(
      [
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '.....BBBBBB.....',
        '.....BB..BB.....',
        '................',
        '................',
      ],
      { '.': '', B: '#2563EB' }
    ),
  },
  {
    id: 'jeans_midnight',
    name: 'Midnight Skater Jeans',
    category: 'jeans',
    slot: 'bottom',
    price: 550,
    description: 'Baggy dark slate jeans.',
    pixels: compileLayer(
      [
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '.....DDDDDD.....',
        '....DDD..DDD....',
        '................',
        '................',
      ],
      { '.': '', D: '#1E293B' }
    ),
  },
  {
    id: 'jeans_pink_patch',
    name: 'Pink Patch Jeans',
    category: 'jeans',
    slot: 'bottom',
    price: 680,
    description: 'Light denim with custom pink patches.',
    pixels: compileLayer(
      [
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '.....BBPBBB.....',
        '.....BB..PB.....',
        '................',
        '................',
      ],
      { '.': '', B: '#38BDF8', P: '#FF85C0' }
    ),
  },

  // SHOES
  {
    id: 'shoes_sneakers',
    name: 'White Sneakers',
    category: 'shoes',
    slot: 'shoes',
    price: 0,
    description: 'Clean pixel kicks.',
    pixels: compileLayer(
      [
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '....WWW..WWW....',
        '................',
      ],
      { '.': '', W: '#FFFFFF' }
    ),
  },
  {
    id: 'shoes_pink_high',
    name: 'Pink High-Tops',
    category: 'shoes',
    slot: 'shoes',
    price: 520,
    description: 'Hot pink arcade high-top sneakers.',
    pixels: compileLayer(
      [
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '.....PP..PP.....',
        '....PWW..WWP....',
        '................',
      ],
      { '.': '', P: '#FF2E93', W: '#FFFFFF' }
    ),
  },
  {
    id: 'shoes_lime_boots',
    name: 'Neon Chunky Boots',
    category: 'shoes',
    slot: 'shoes',
    price: 720,
    description: 'Sturdy dark boots with lime soles.',
    pixels: compileLayer(
      [
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '.....KK..KK.....',
        '....GGG..GGG....',
        '................',
      ],
      { '.': '', K: '#1B1F29', G: '#5CFF47' }
    ),
  },

  // ACCESSORIES
  {
    id: 'acc_frog_cap',
    name: 'Pip Frog Cap',
    category: 'accessory',
    slot: 'accessory',
    price: 750,
    description: 'Cozy frog beanie inspired by Pip!',
    pixels: compileLayer(
      [
        '................',
        '...GG......GG...',
        '..GWWG....GWWG..',
        '..GWKG....GWKG..',
        '..GGGGGGGGGGGG..',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
      ],
      { '.': '', G: '#5CFF47', W: '#FFFFFF', K: '#0F380F' }
    ),
  },
  {
    id: 'acc_shades',
    name: 'Cool Pixel Shades',
    category: 'accessory',
    slot: 'accessory',
    price: 580,
    description: 'Retro 8-bit sunglasses.',
    pixels: compileLayer(
      [
        '................',
        '................',
        '................',
        '................',
        '................',
        '...KKKKKKKKKK...',
        '....KKW..KKW....',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
      ],
      { '.': '', K: '#0B0D12', W: '#FFFFFF' }
    ),
  },
  {
    id: 'acc_headphones',
    name: 'Pink Headphones',
    category: 'accessory',
    slot: 'accessory',
    price: 880,
    description: 'Chiptune studio headphones.',
    pixels: compileLayer(
      [
        '................',
        '....PPPPPPPP....',
        '...P........P...',
        '...P........P...',
        '..PP........PP..',
        '..PP........PP..',
        '..PP........PP..',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
      ],
      { '.': '', P: '#FF2E93' }
    ),
  },
  {
    id: 'acc_pink_bow',
    name: 'Sparkle Pink Bow',
    category: 'accessory',
    slot: 'accessory',
    price: 500,
    description: 'Cute bubblegum ribbon bow.',
    pixels: compileLayer(
      [
        '................',
        '.......PP.......',
        '.....PPWWPP.....',
        '......PPPP......',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
      ],
      { '.': '', P: '#FF2E93', W: '#FFFFFF' }
    ),
  },
  {
    id: 'acc_gold_chain',
    name: 'Gold Star Chain',
    category: 'accessory',
    slot: 'accessory',
    price: 1200,
    description: 'Blingy 8-bit gold necklace.',
    pixels: compileLayer(
      [
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '.....YYYYYY.....',
        '......YYYY......',
        '.......YY.......',
        '................',
        '................',
        '................',
        '................',
        '................',
      ],
      { '.': '', Y: '#FFD60A' }
    ),
  },
];

export const DEFAULT_OWNED_OUTFITS = [
  'tshirt_lime_basic',
  'jeans_blue',
  'shoes_sneakers',
];

export const DEFAULT_EQUIPPED_OUTFITS = [
  'tshirt_lime_basic',
  'jeans_blue',
  'shoes_sneakers',
];

export function composeAvatarPixels(equippedIds: string[]): string[] {
  const result = [...BASE_BODY_PIXELS];
  const slotOrder: OutfitSlot[] = ['bottom', 'shoes', 'top', 'accessory'];

  for (const slot of slotOrder) {
    const item = OUTFIT_SHOP_ITEMS.find(
      (it) => it.slot === slot && equippedIds.includes(it.id)
    );
    if (!item) continue;
    for (let i = 0; i < 256; i++) {
      if (item.pixels[i]) {
        result[i] = item.pixels[i];
      }
    }
  }
  return result;
}
