export interface ModerationCheckResult {
  allowed: boolean;
  category?: 'THREAT' | 'PROFANITY' | 'HARASSMENT' | 'SPAM';
  reason?: string;
}

// Normalize leetspeak, zero-width chars, repeated characters & punctuation tricks
function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/0/g, 'o')
    .replace(/1|!/g, 'i')
    .replace(/3/g, 'e')
    .replace(/4|@/g, 'a')
    .replace(/5|\$/g, 's')
    .replace(/7/g, 't')
    .replace(/[^a-z\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function collapseRepeats(text: string): string {
  return text.replace(/(.)\1{2,}/g, '$1$1');
}

function compactNoSpaces(text: string): string {
  return text.replace(/\s+/g, '');
}

// Real-world threats & severe harm (ALWAYS blocked regardless of werewolf context)
const THREAT_PATTERNS: RegExp[] = [
  /\b(aku|saya|gua|aq)\s+(nak|akan|mahu|pasti)\s+(bunuh|tetak|tikam|tembak|belasah|bakar|cari)\s+(kau|awak|kamu|ko|family|keluarga|mak|bapak|rumah)\b/,
  /\b(i\s+will|gonna|going\s+to|imma)\s+(kill|murder|stab|shoot|hurt|dox|find)\s+(you|u|ur\s+family|your\s+family)\b/,
  /\b(kill\s+yourself|kys|go\s+die|pergi\s+mati|mati\s+la[h]?|mampus\s+la[h]?)\b/,
  /\b(cari\s+rumah|tahu\s+alamat|sebar\s+alamat|sebar\s+gambar|doxx?)\b/,
  /\b(jumpa\s+kat\s+luar|tunggu\s+kat\s+luar|pukul\s+kau|rogol|rape)\b/,
];

// Explicit Malay & English profanity / severe insults (checked as whole words & spaced bypasses)
const PROFANITY_WORDS: string[] = [
  'babi',
  'bab1',
  'pukimak',
  'puki',
  'pantat',
  'butoh',
  'buto',
  'kote',
  'lancau',
  'lanjiao',
  'cipet',
  'cilaka',
  'celaka',
  'kimak',
  'jubur',
  'pepek',
  'sundal',
  'pelacur',
  'jalang',
  'sial',
  'sialan',
  'bangsat',
  'keparat',
  'haramjadah',
  'laknat',
  'bodo',
  'bodoh',
  'bangang',
  'tolol',
  'goblok',
  'bahlul',
  'bahalol',
  'anjing',
  'setan',
  'syaitan',
  'barua',
  'fuck',
  'fucking',
  'motherfucker',
  'mf',
  'shit',
  'bullshit',
  'bitch',
  'asshole',
  'bastard',
  'dickhead',
  'pussy',
  'cunt',
  'slut',
  'whore',
  'retard',
  'retarded',
  'stfu',
  'nigger',
  'faggot',
];

// Targeted obfuscated tokens (checked against space-collapsed string to stop "b a b i" / "f.u.c.k")
const COMPACT_BLOCKLIST: string[] = [
  'pukimak',
  'lancau',
  'lanjiao',
  'haramjadah',
  'motherfucker',
  'fuckyou',
  'asshole',
  'dickhead',
  'nigger',
  'faggot',
  'kys',
];

// Targeted harassment phrases
const HARASSMENT_PATTERNS: RegExp[] = [
  /\b(kau|awak|ko|lu)\s+(ni\s+)?(bodoh|bangang|tolol|sampah|babi|anjing|loser|trash|useless|idiot|stupid|moron)\b/,
  /\b(you|u|ur)\s+(are|r)?\s*(stupid|idiot|dumb|trash|garbage|loser|worthless|moron)\b/,
  /\b(diam\s+la[h]?\s+(bodoh|bangang|sampah|babi|sial)|shut\s+up\s+(idiot|bitch|stupid|loser))\b/,
  /\b(macam\s+babi|macam\s+anjing|otak\s+udang|tak\s+guna|anak\s+haram)\b/,
];

// Innocent werewolf strategy phrases are NOT flagged unless paired with profanity/threats.
// Example: "Saya rasa Afiq pembunuh", "Undi dia", "Tembak suspek", "Selamatkan Doktor" all pass cleanly.

const lastMessageByUser = new Map<string, { text: string; atMs: number; repeatCount: number }>();

export function moderateChatMessage(
  userId: string,
  rawMessage: string,
  nowMs = Date.now(),
): ModerationCheckResult {
  const trimmed = rawMessage.trim();
  if (!trimmed) {
    return { allowed: false, category: 'SPAM', reason: 'Mesej kosong tidak boleh dihantar.' };
  }
  if (trimmed.length > 240) {
    return {
      allowed: false,
      category: 'SPAM',
      reason: 'Mesej terlalu panjang (had maksimum 240 aksara).',
    };
  }

  // Flood / repeated exact-spam check
  const norm = normalizeText(trimmed);
  const collapsed = collapseRepeats(norm);
  const prev = lastMessageByUser.get(userId);
  if (prev && nowMs - prev.atMs < 15000 && prev.text === collapsed && collapsed.length >= 2) {
    const nextCount = prev.repeatCount + 1;
    lastMessageByUser.set(userId, { text: collapsed, atMs: nowMs, repeatCount: nextCount });
    if (nextCount >= 3) {
      return {
        allowed: false,
        category: 'SPAM',
        reason: 'Spam mesej berulang dikesan dalam chat.',
      };
    }
  } else {
    lastMessageByUser.set(userId, { text: collapsed, atMs: nowMs, repeatCount: 1 });
  }

  // Excessively repeated single characters (e.g., "aaaaaaaaaaaaaaa")
  if (/(.)\1{9,}/i.test(trimmed)) {
    return {
      allowed: false,
      category: 'SPAM',
      reason: 'Spam aksara berulang tidak dibenarkan.',
    };
  }

  // 1. Real-world threats (check both normalized & repeat-collapsed)
  for (const pat of THREAT_PATTERNS) {
    if (pat.test(norm) || pat.test(collapsed)) {
      return {
        allowed: false,
        category: 'THREAT',
        reason: 'Ugutan dunia sebenar atau bahasa mengancam dikesan.',
      };
    }
  }

  // 2. Targeted harassment
  for (const pat of HARASSMENT_PATTERNS) {
    if (pat.test(norm) || pat.test(collapsed)) {
      return {
        allowed: false,
        category: 'HARASSMENT',
        reason: 'Gangguan atau penghinaan terhadap pemain lain dikesan.',
      };
    }
  }

  // 3. Explicit profanity tokens
  const words = new Set([...norm.split(' '), ...collapsed.split(' ')].filter(Boolean));
  for (const bad of PROFANITY_WORDS) {
    if (words.has(bad)) {
      return {
        allowed: false,
        category: 'PROFANITY',
        reason: 'Kata kesat atau bahasa tidak sopan dikesan.',
      };
    }
  }

  // 4. Spaced / obfuscated profanity bypass (e.g. "f.u.c.k y.o.u" or "p u k i m a k")
  const compact = compactNoSpaces(collapsed);
  // Also catch single-letter separated short severe words (only if raw text has spaced letters)
  const spacedShortMatch = /\b([a-z][\s.\-_*]+){3,}[a-z]\b/i.test(trimmed);
  for (const bad of COMPACT_BLOCKLIST) {
    if (compact.includes(bad)) {
      return {
        allowed: false,
        category: 'PROFANITY',
        reason: 'Cubaan menyembunyikan kata kesat dikesan.',
      };
    }
  }
  if (spacedShortMatch) {
    const spacedCollapsed = compactNoSpaces(
      trimmed
        .toLowerCase()
        .replace(/[^a-z\s]/g, ' ')
        .replace(/\b([a-z])\s+(?=[a-z]\b)/g, '$1'),
    );
    for (const bad of ['babi', 'puki', 'fuck', 'shit', 'bitch', 'cunt', 'sial', 'kote']) {
      if (spacedCollapsed.includes(bad)) {
        return {
          allowed: false,
          category: 'PROFANITY',
          reason: 'Cubaan memintas penapis kata kesat dikesan.',
        };
      }
    }
  }

  return { allowed: true };
}
