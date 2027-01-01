import type { AnyRoleId, DifficultyId, LanguageCode, TeamId, WinnerOutcome } from './types.ts';

export function resolveLang(lang?: LanguageCode | null): LanguageCode {
  return lang === 'en' ? 'en' : 'ms';
}

export function roleLabel(role: AnyRoleId, _lang?: LanguageCode | null): string {
  // Per bilingual rules, key game role names stay clear and consistent in English
  // for both natural Bahasa Melayu and English mode.
  switch (role) {
    case 'PEMBUNUH':
      return 'Killer';
    case 'DOKTOR':
      return 'Doctor';
    case 'DETEKTIF':
      return 'Detective';
    case 'PERAMAL':
      return 'Seer';
    case 'VILLAGER':
      return 'Villager';
    case 'JOKER':
      return 'Joker';
    case 'GUARDIAN':
      return 'Guardian';
    case 'DEVIL':
      return 'Devil';
    case 'COPIER':
      return 'Copier';
    case 'THIEF':
      return 'The Thief';
    case 'JUDGE':
      return 'The Judge';
    case 'ENVIOUS':
      return 'The Envious';
  }
}

export function teamLabel(team: TeamId, lang?: LanguageCode | null): string {
  const l = resolveLang(lang);
  if (team === 'GOOD') return 'Good Team';
  if (team === 'EVIL') return 'Evil Team';
  return l === 'en' ? 'Neutral Team' : 'Neutral';
}

export function winnerLabel(winner: WinnerOutcome, lang?: LanguageCode | null): string {
  const l = resolveLang(lang);
  if (winner === 'GOOD') return l === 'en' ? 'GOOD TEAM WINS' : 'GOOD TEAM MENANG';
  if (winner === 'EVIL') return l === 'en' ? 'EVIL TEAM WINS' : 'EVIL TEAM MENANG';
  if (winner === 'COPIER') return l === 'en' ? 'COPIER WINS' : 'COPIER MENANG';
  return l === 'en' ? 'JOKER WINS' : 'JOKER MENANG';
}

export function difficultyLabel(diff: DifficultyId, lang?: LanguageCode | null): string {
  const l = resolveLang(lang);
  if (diff === 'EASY') return l === 'en' ? 'EASY' : 'MUDAH';
  if (diff === 'HARD') return l === 'en' ? 'HARD' : 'SUKAR';
  return l === 'en' ? 'NORMAL' : 'BIASA';
}

export function formatRoleReport(
  lang: LanguageCode | null | undefined,
  ms: string,
  en: string,
): string {
  return resolveLang(lang) === 'en' ? en : ms;
}

export const ROLE_SHORT_DESC: Record<AnyRoleId, { ms: string; en: string }> = {
  PEMBUNUH: {
    ms: 'Memilih seorang pemain untuk dibunuh setiap malam bagi membantu Evil Team menang.',
    en: 'Selects one player to eliminate each night to help Evil Team win.',
  },
  DOKTOR: {
    ms: 'Menyelamatkan seorang pemain daripada serangan Killer setiap malam (diri sendiri sekali sahaja).',
    en: 'Protects one player from Killer each night (can self-heal only once per match).',
  },
  DETEKTIF: {
    ms: 'Menembak seorang pemain setiap malam. Selagi hidup, tiada Voting pada pagi itu.',
    en: 'Shoots one player each night. While alive, no morning voting takes place.',
  },
  PERAMAL: {
    ms: 'Meneka sama ada sasaran ialah EVIL atau NEUTRAL. Betul: sasaran mati; salah: Seer mati.',
    en: 'Predicts whether a target is EVIL or NEUTRAL. Correct eliminates target; wrong eliminates Seer.',
  },
  VILLAGER: {
    ms: 'Tiada kuasa malam. Perhatikan pemain lain dan bantu Good Team melalui Voting.',
    en: 'No night ability. Observe other players and help Good Team through voting.',
  },
  JOKER: {
    ms: 'Neutral. Menang secara individu jika ditembak Detective atau tersingkir melalui Voting.',
    en: 'Neutral. Wins individually if shot by Detective or voted out with the highest votes.',
  },
  GUARDIAN: {
    ms: 'Melindungi seorang pemain lain daripada Killer, Detective dan Seer setiap malam.',
    en: 'Protects another player from Killer, Detective, and Seer each night.',
  },
  DEVIL: {
    ms: 'Mengikat sasaran dengan Shadow Bond; turut mematahkan perlindungan Guardian jika sama sasaran.',
    en: 'Links a target with Shadow Bond; also breaks Guardian protection on the same target.',
  },
  COPIER: {
    ms: 'Malam pertama sahaja: copy satu sasaran kekal. Mengikut kematian dan menang/kalah sasaran.',
    en: 'Night 1 only: permanently copies one target. Follows that target’s death and victory/defeat.',
  },
  THIEF: {
    ms: 'Malam pertama sahaja: mencuri role pemain lain (atau bertukar tempat dengan Villager).',
    en: 'Night 1 only: steals another player’s role (or exchanges places with a Villager).',
  },
  JUDGE: {
    ms: 'Selepas Detective mati, boleh menghakimi sasaran atau memecahkan seri Voting.',
    en: 'After Detective dies, can execute a special judgment or break tied votes safely.',
  },
  ENVIOUS: {
    ms: 'Bermula sebagai Evil Team. Selepas 3 malam, boleh memilih pemain disayangi dan bertukar ke Good Team.',
    en: 'Starts on Evil Team. After 3 nights, may choose a loved player and switch to Good Team.',
  },
};

export interface UIStrings {
  // Common
  back: string;
  cancel: string;
  confirm: string;
  close: string;
  save: string;
  loading: string;
  logout: string;
  continueBtn: string;
  previousPage: string;
  nextPage: string;
  pageOf: (cur: number, total: number) => string;
  readPct: (pct: number) => string;
  contentsLabel: string;
  // Language selection
  langSelectEyebrow: string;
  langSelectTitle: string;
  langSelectSubtitle: string;
  langMsTitle: string;
  langMsDesc: string;
  langEnTitle: string;
  langEnDesc: string;
  langConfirmBtn: string;
  langSaving: string;
  // Main menu
  menuSubtitle: string;
  playBtn: string;
  shopBtn: string;
  wheelBtn: string;
  rolesBtn: string;
  boxesBtn: string;
  tasksBtn: string;
  profileBtn: string;
  optionsBtn: string;
  settingsBtn: string;
  starPlanBtn: string;
  upgradeBtn: string;
  book1Title: string;
  book1Sub: string;
  book2Title: string;
  book2Sub: string;
  footerMatches: string;
  footerWins: string;
  footerTasksClaimed: string;
  // Mode & setup
  modeTitle: string;
  modeSub: string;
  offlineTitle: string;
  offlineDesc: string;
  onlineTitle: string;
  onlineDesc: string;
  roleSelectTitle: string;
  roleSelectSub: string;
  basicModeTitle: string;
  basicModeDesc: string;
  advancedModeTitle: string;
  advancedModeDesc: string;
  setupTitle: string;
  setupSub: string;
  advSetupTitle: string;
  advSetupSub: string;
  totalPlayers: string;
  botDifficulty: string;
  createGame: string;
  creatingGame: string;
  // Settings / Options
  languageSectionTitle: string;
  languageSectionDesc: string;
  audioTitle: string;
  musicLabel: string;
  sfxLabel: string;
  displayTitle: string;
  displayFull: string;
  displayFullDesc: string;
  displayCompact: string;
  displayCompactDesc: string;
  openTutorial: string;
  // Game Board
  nightPhase: (r: number) => string;
  morningPhase: (r: number) => string;
  votingPhase: (r: number) => string;
  voteResultPhase: (r: number) => string;
  finishedPhase: string;
  roleRevealPhase: string;
  aliveCountLabel: string;
  spectatorMode: string;
  exitBtn: string;
  book1Short: string;
  book2Short: string;
  nightTrackerTitle: string;
  hostLogTitle: string;
  myRoleTitle: string;
  rolesRevealTab: string;
  gameReportsTab: string;
  currentNightOnlyBadge: string;
  lockedPreviousNights: string;
  fullArchiveUnlocked: string;
  noReportsYet: string;
  viewArchiveBtn: string;
  playAgainBtn: string;
  returnMenuBtn: string;
  // Voting
  voteActionTitle: string;
  voteConfirmBtn: string;
  voteSubmitted: string;
  skipVote: string;
  judgeSpecialTitle: string;
  judgeDeclineBtn: string;
  judgeVerdictBtn: string;
  judgeTiebreakBtn: string;
  // Auth
  loginTab: string;
  registerTab: string;
  fullNameLabel: string;
  usernameLabel: string;
  passwordLabel: string;
  loginBtn: string;
  registerBtn: string;
  authTagline: string;
  // Loading screen
  loadingTitle: string;
  loadingSub: string;
}

const MS_STRINGS: UIStrings = {
  back: 'KEMBALI',
  cancel: 'BATAL',
  confirm: 'SAHKAN',
  close: 'TUTUP',
  save: 'SIMPAN',
  loading: 'MEMUATKAN...',
  logout: 'LOG KELUAR',
  continueBtn: 'TERUSKAN',
  previousPage: 'Halaman Sebelum',
  nextPage: 'Halaman Seterusnya',
  pageOf: (c, t) => `Halaman ${c} daripada ${t}`,
  readPct: (p) => `${p}% DIBACA`,
  contentsLabel: 'ISI',
  langSelectEyebrow: 'PILIHAN BAHASA',
  langSelectTitle: 'Pilih Bahasa Anda',
  langSelectSubtitle:
    'Pilihan ini akan disimpan ke akaun anda dan boleh ditukar bila-bila masa melalui menu Pilihan (Options).',
  langMsTitle: 'Bahasa Melayu',
  langMsDesc: 'Bahasa Melayu semula jadi dengan istilah permainan penting dikekalkan dalam English.',
  langEnTitle: 'English',
  langEnDesc: 'Full English experience across every screen, report, and guidebook.',
  langConfirmBtn: 'TERUSKAN KE LOADING SCREEN',
  langSaving: 'MENYIMPAN...',
  menuSubtitle:
    'Siapa yang boleh dipercayai apabila bulan mula berdarah? Bongkar rahsia setiap pemain, kumpul ganjaran dan kuasai kedua-dua buku panduan.',
  playBtn: 'MAIN',
  shopBtn: 'KEDAI',
  wheelBtn: 'RODA BERTUAH',
  rolesBtn: 'PERANAN',
  boxesBtn: 'KOTAK',
  tasksBtn: 'TUGASAN',
  profileBtn: 'PROFIL',
  optionsBtn: 'PILIHAN',
  settingsBtn: 'TETAPAN',
  starPlanBtn: 'PELAN STAR',
  upgradeBtn: 'NAIK TARAF',
  book1Title: 'BOOK 1: ROLE GUIDEBOOK',
  book1Sub: '14 Halaman · Basic & Advanced Roles',
  book2Title: 'BOOK 2: SPECIAL INTERACTION',
  book2Sub: '11 Halaman · Peraturan Khas & Kemenangan',
  footerMatches: 'perlawanan',
  footerWins: 'menang',
  footerTasksClaimed: 'tugasan harian dituntut',
  modeTitle: 'PILIH MOD PERMAINAN',
  modeSub: 'Tentukan cara anda ingin memasuki dunia WEREWOLF: THE BROKEN ROLES.',
  offlineTitle: 'MOD LUAR TALIAN',
  offlineDesc: 'Bermain bersama BOT pintar dalam Basic Mode atau Advanced Mode.',
  onlineTitle: 'MOD DALAM TALIAN',
  onlineDesc: 'Sertai bilik berbilang pemain sebenar dengan sembang langsung.',
  roleSelectTitle: 'PILIH JENIS PERMAINAN',
  roleSelectSub: 'Pilih antara Basic Mode (6–10 pemain) atau Advanced Mode (12–20 pemain).',
  basicModeTitle: 'BASIC MODE',
  basicModeDesc: '6 peranan asas: Killer, Doctor, Detective, Seer, Villager dan Joker.',
  advancedModeTitle: 'ADVANCED MODE',
  advancedModeDesc: 'Semua 6 Basic Roles + 1 hingga 6 Advanced Roles (Guardian, Devil, Copier, The Thief, The Judge, The Envious).',
  setupTitle: 'PERSEDIAAN BASIC MODE',
  setupSub: 'Tetapkan jumlah pemain dan tahap kesukaran BOT.',
  advSetupTitle: 'PERSEDIAAN ADVANCED MODE',
  advSetupSub: 'Pilih 12–20 pemain dan 1–6 Advanced Roles unik.',
  totalPlayers: 'Jumlah Pemain',
  botDifficulty: 'Tahap Kesukaran BOT',
  createGame: 'CIPTA PERMAINAN',
  creatingGame: 'MENYEDIAKAN...',
  languageSectionTitle: 'Bahasa Aplikasi',
  languageSectionDesc: 'Perubahan bahasa terus dikemas kini di seluruh aplikasi tanpa kehilangan progres.',
  audioTitle: 'Kawalan Audio',
  musicLabel: 'Muzik Latar',
  sfxLabel: 'Kesan Bunyi (SFX)',
  displayTitle: 'Pilihan Paparan',
  displayFull: 'Paparan Penuh',
  displayFullDesc: 'Atmosfera penuh dengan kabus dan pencahayaan.',
  displayCompact: 'Paparan Ringkas',
  displayCompactDesc: 'Kurangkan kesan kabus untuk prestasi lancar.',
  openTutorial: 'BUKA TUTORIAL',
  nightPhase: (r) => `MALAM ${r}`,
  morningPhase: (r) => `PAGI ${r}`,
  votingPhase: (r) => `VOTING ${r}`,
  voteResultPhase: (r) => `KEPUTUSAN VOTING ${r}`,
  finishedPhase: 'PERMAINAN TAMAT',
  roleRevealPhase: 'PENDEDAHAN ROLE',
  aliveCountLabel: 'hidup',
  spectatorMode: 'Mod Penonton',
  exitBtn: 'KELUAR',
  book1Short: 'BOOK 1',
  book2Short: 'BOOK 2',
  nightTrackerTitle: 'TURUTAN MALAM',
  hostLogTitle: 'DIALOG HOST & KAMPUNG',
  myRoleTitle: 'ROLE SAYA',
  rolesRevealTab: 'PENDEDAHAN ROLE',
  gameReportsTab: 'GAME REPORTS',
  currentNightOnlyBadge: 'Malam Semasa Sahaja',
  lockedPreviousNights: 'Laporan malam terdahulu dikunci sehingga permainan tamat.',
  fullArchiveUnlocked: 'Arkib laporan lengkap telah dibuka!',
  noReportsYet: 'Belum ada laporan direkodkan untuk bahagian ini.',
  viewArchiveBtn: 'GAME REPORTS',
  playAgainBtn: 'MAIN SEMULA',
  returnMenuBtn: 'MAIN MENU',
  voteActionTitle: 'Fasa Voting',
  voteConfirmBtn: 'HANTAR UNDI',
  voteSubmitted: 'Undi anda telah direkodkan.',
  skipVote: 'Langkau Undi',
  judgeSpecialTitle: 'Keputusan Khas The Judge',
  judgeDeclineBtn: 'Tolak (Voting Biasa)',
  judgeVerdictBtn: 'Jatuhkan Hukuman',
  judgeTiebreakBtn: 'Putuskan Seri',
  loginTab: 'LOG MASUK',
  registerTab: 'DAFTAR AKAUN',
  fullNameLabel: 'Nama Penuh',
  usernameLabel: 'Nama Pengguna',
  passwordLabel: 'Kata Laluan',
  loginBtn: 'LOG MASUK',
  registerBtn: 'CIPTA AKAUN',
  authTagline: 'Permainan misteri dan strategi dark fantasy bersama BOT atau pemain sebenar.',
  loadingTitle: 'WEREWOLF: THE BROKEN ROLES',
  loadingSub: 'MENYEDIAKAN DUNIA RAVENCREST...',
};

const EN_STRINGS: UIStrings = {
  back: 'BACK',
  cancel: 'CANCEL',
  confirm: 'CONFIRM',
  close: 'CLOSE',
  save: 'SAVE',
  loading: 'LOADING...',
  logout: 'LOG OUT',
  continueBtn: 'CONTINUE',
  previousPage: 'Previous Page',
  nextPage: 'Next Page',
  pageOf: (c, t) => `Page ${c} of ${t}`,
  readPct: (p) => `${p}% READ`,
  contentsLabel: 'INDEX',
  langSelectEyebrow: 'LANGUAGE SELECTION',
  langSelectTitle: 'Choose Your Language',
  langSelectSubtitle:
    'Your choice is saved to your account and can be changed anytime in Options.',
  langMsTitle: 'Bahasa Melayu',
  langMsDesc: 'Natural Malay interface while keeping key game terminology in English.',
  langEnTitle: 'English',
  langEnDesc: 'Complete English experience across every screen, report, and guidebook.',
  langConfirmBtn: 'CONTINUE TO LOADING SCREEN',
  langSaving: 'SAVING...',
  menuSubtitle:
    'Who can you trust when the moon bleeds? Uncover every secret, earn rewards, and master both official guidebooks.',
  playBtn: 'PLAY',
  shopBtn: 'SHOP',
  wheelBtn: 'LUCKY WHEEL',
  rolesBtn: 'ROLES',
  boxesBtn: 'BOXES',
  tasksBtn: 'TASKS',
  profileBtn: 'PROFILE',
  optionsBtn: 'OPTIONS',
  settingsBtn: 'SETTINGS',
  starPlanBtn: 'STAR PLAN',
  upgradeBtn: 'UPGRADE',
  book1Title: 'BOOK 1: ROLE GUIDEBOOK',
  book1Sub: '14 Pages · Basic & Advanced Roles',
  book2Title: 'BOOK 2: SPECIAL INTERACTION',
  book2Sub: '11 Pages · Special Rules & Victory',
  footerMatches: 'matches',
  footerWins: 'wins',
  footerTasksClaimed: 'daily tasks claimed',
  modeTitle: 'SELECT GAME MODE',
  modeSub: 'Choose how you want to enter WEREWOLF: THE BROKEN ROLES.',
  offlineTitle: 'OFFLINE MODE',
  offlineDesc: 'Play against smart bots in Basic Mode or Advanced Mode.',
  onlineTitle: 'ONLINE MODE',
  onlineDesc: 'Join live multiplayer rooms with real players and isolated chat.',
  roleSelectTitle: 'SELECT MATCH TYPE',
  roleSelectSub: 'Choose between Basic Mode (6–10 players) or Advanced Mode (12–20 players).',
  basicModeTitle: 'BASIC MODE',
  basicModeDesc: '6 core roles: Killer, Doctor, Detective, Seer, Villager, and Joker.',
  advancedModeTitle: 'ADVANCED MODE',
  advancedModeDesc: 'All 6 Basic Roles + 1 to 6 Advanced Roles (Guardian, Devil, Copier, The Thief, The Judge, The Envious).',
  setupTitle: 'BASIC MODE SETUP',
  setupSub: 'Configure player count and bot difficulty.',
  advSetupTitle: 'ADVANCED MODE SETUP',
  advSetupSub: 'Choose 12–20 players and 1–6 unique Advanced Roles.',
  totalPlayers: 'Total Players',
  botDifficulty: 'Bot Difficulty',
  createGame: 'CREATE MATCH',
  creatingGame: 'PREPARING...',
  languageSectionTitle: 'Application Language',
  languageSectionDesc: 'Language changes apply immediately across the entire app without losing progress.',
  audioTitle: 'Audio Controls',
  musicLabel: 'Background Music',
  sfxLabel: 'Sound Effects (SFX)',
  displayTitle: 'Display Mode',
  displayFull: 'Full Display',
  displayFullDesc: 'Full atmosphere with fog and ambient lighting.',
  displayCompact: 'Compact Display',
  displayCompactDesc: 'Reduced ambient effects for smoother performance.',
  openTutorial: 'OPEN TUTORIAL',
  nightPhase: (r) => `NIGHT ${r}`,
  morningPhase: (r) => `MORNING ${r}`,
  votingPhase: (r) => `VOTING ${r}`,
  voteResultPhase: (r) => `VOTE RESULT ${r}`,
  finishedPhase: 'MATCH ENDED',
  roleRevealPhase: 'ROLE REVEAL',
  aliveCountLabel: 'alive',
  spectatorMode: 'Spectator Mode',
  exitBtn: 'EXIT',
  book1Short: 'BOOK 1',
  book2Short: 'BOOK 2',
  nightTrackerTitle: 'NIGHT TURN ORDER',
  hostLogTitle: 'HOST & VILLAGE LOG',
  myRoleTitle: 'MY ROLE',
  rolesRevealTab: 'ROLES REVEAL',
  gameReportsTab: 'GAME REPORTS',
  currentNightOnlyBadge: 'Current Night Only',
  lockedPreviousNights: 'Previous night reports are locked until the match ends.',
  fullArchiveUnlocked: 'Full match report archive unlocked!',
  noReportsYet: 'No events recorded for this section yet.',
  viewArchiveBtn: 'GAME REPORTS',
  playAgainBtn: 'PLAY AGAIN',
  returnMenuBtn: 'MAIN MENU',
  voteActionTitle: 'Voting Phase',
  voteConfirmBtn: 'SUBMIT VOTE',
  voteSubmitted: 'Your vote has been recorded.',
  skipVote: 'Skip Vote',
  judgeSpecialTitle: 'The Judge Special Decision',
  judgeDeclineBtn: 'Decline (Normal Vote)',
  judgeVerdictBtn: 'Issue Judgment',
  judgeTiebreakBtn: 'Break Tie',
  loginTab: 'LOG IN',
  registerTab: 'SIGN UP',
  fullNameLabel: 'Full Name',
  usernameLabel: 'Username',
  passwordLabel: 'Password',
  loginBtn: 'LOG IN',
  registerBtn: 'CREATE ACCOUNT',
  authTagline: 'A dark fantasy mystery and strategy game against bots or real players.',
  loadingTitle: 'WEREWOLF: THE BROKEN ROLES',
  loadingSub: 'PREPARING RAVENCREST VILLAGE...',
};

export function getStrings(lang?: LanguageCode | null): UIStrings {
  return resolveLang(lang) === 'en' ? EN_STRINGS : MS_STRINGS;
}
