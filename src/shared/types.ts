import type { BoxId, CurrencyId, PowerUpId, RoleLevel } from './economy.ts';

export type RoleId =
  | 'PEMBUNUH'
  | 'DOKTOR'
  | 'DETEKTIF'
  | 'PERAMAL'
  | 'VILLAGER'
  | 'JOKER';

export type AdvancedRoleId =
  | 'GUARDIAN'
  | 'DEVIL'
  | 'COPIER'
  | 'THIEF'
  | 'JUDGE'
  | 'ENVIOUS';

export type AnyRoleId = RoleId | AdvancedRoleId;

export type GameModeType = 'BASIC' | 'ADVANCED';

export type TeamId = 'GOOD' | 'EVIL' | 'NEUTRAL';

export type DifficultyId = 'EASY' | 'NORMAL' | 'HARD';

export type ThemeId =
  | 'obsidian-crimson'
  | 'moonlit-violet'
  | 'ashen-gold'
  | 'star-eclipse'
  | 'astral-throne'
  | 'crimson-sovereign';

export type DisplayMode = 'full' | 'compact';

export type LanguageCode = 'ms' | 'en';

export type GamePhase =
  | 'ROLE_REVEAL'
  | 'NIGHT_ACTION'
  | 'NIGHT_RESOLVING'
  | 'MORNING_REPORT'
  | 'VOTING'
  | 'VOTE_RESULT'
  | 'FINISHED';

export type WinnerOutcome = 'GOOD' | 'EVIL' | 'JOKER' | 'COPIER';

export type AchievementId =
  | 'guardian_of_the_village'
  | 'the_perfect_trick'
  | 'night_hunter';

export interface UserSettings {
  theme: ThemeId;
  musicEnabled: boolean;
  musicVolume: number; // 0..100
  sfxEnabled: boolean;
  sfxVolume: number; // 0..100
  displayMode: DisplayMode;
  language?: LanguageCode | null;
}

export type ReportEventKind =
  | 'KILL'
  | 'SAVE'
  | 'BLOCK'
  | 'SHOT'
  | 'PREDICT'
  | 'TRANSFORM'
  | 'BOND'
  | 'COPY'
  | 'ENVIOUS'
  | 'VOTE'
  | 'SKIP'
  | 'ELIMINATION'
  | 'VICTORY'
  | 'INFO';

export interface GameReportEvent {
  id: string;
  phaseKey: string;
  round: number;
  phaseType: 'NIGHT' | 'MORNING' | 'VOTING' | 'GAME_END';
  role?: AnyRoleId;
  kind: ReportEventKind;
  textMs: string;
  textEn: string;
  hiddenDuringGame?: boolean;
  visibleToPlayerIds?: string[];
}

export interface GameReportSection {
  key: string;
  round: number;
  phaseType: 'NIGHT' | 'MORNING' | 'VOTING' | 'GAME_END';
  titleMs: string;
  titleEn: string;
  events: GameReportEvent[];
}

export interface AchievementProgress {
  id: AchievementId;
  name: string;
  description: string;
  target: number;
  progress: number;
  unlocked: boolean;
  unlockedAt: string | null;
}

export interface RoleCharacterState {
  level: RoleLevel;
  cards: number;
  probability: number; // pemberat asas
}

export interface AdvancedRoleCharacterState extends RoleCharacterState {
  unlocked: boolean;
}

export interface AdvancedRoleCardReward {
  roleId: AdvancedRoleId;
  roleName: string;
  isNewUnlock: boolean;
  isDuplicate: boolean;
  isGuaranteed: boolean;
  newCardCount: number;
}

export interface WheelHistoryEntry {
  id: string;
  rewardCurrency: CurrencyId;
  amount: number;
  label: string;
  method: 'FREE' | 'BONUS' | 'ADS_TICKET';
  createdAt: string;
}

export interface BoxHistoryEntry {
  id: string;
  boxId: BoxId;
  method: 'FREE' | 'BONUS' | 'DIAMOND' | 'ADS_TICKET' | 'FACT_REWARD';
  summary: string;
  createdAt: string;
}

export interface TaskProgressItem {
  id: string;
  group: 'STAR' | 'DIAMOND';
  title: string;
  description: string;
  target: number;
  progress: number;
  completed: boolean;
  claimed: boolean;
  rewardStars: number;
  rewardDiamonds: number;
}

export interface DailyTasksState {
  dayKey: string;
  nextResetAt: number;
  starTasks: TaskProgressItem[];
  diamondTasks: TaskProgressItem[];
  diamondAllCompleted: boolean;
  diamondBonusTicketClaimed: boolean;
}

export interface NotificationDots {
  luckyWheel: boolean;
  rareBox: boolean;
  goodBox: boolean;
  boxes: boolean;
  tasks: boolean;
}

export interface EconomyTransaction {
  id: string;
  type:
    | 'STARTER_GIFT'
    | 'STAR_PLAN_GRANT'
    | 'MATCH_WIN'
    | 'ONLINE_MATCH_WIN'
    | 'SHOP_BUY'
    | 'POWERUP_BUY'
    | 'POWERUP_USE'
    | 'WHEEL_SPIN'
    | 'WHEEL_BONUS_FACT'
    | 'DAILY_STAR_FREE'
    | 'DAILY_STAR_FACT'
    | 'DAILY_STAR_TICKET'
    | 'BOX_RARE_FREE'
    | 'BOX_RARE_BONUS'
    | 'BOX_RARE_FACT'
    | 'BOX_RARE_TICKET'
    | 'BOX_GOOD_FREE'
    | 'BOX_GOOD_FACT'
    | 'BOX_GOOD_DIAMOND'
    | 'BOX_GOOD_TICKET'
    | 'BOX_LEGEND_DIAMOND'
    | 'FACT_GOOD_BOX_SESSION'
    | 'TASK_REWARD'
    | 'TASK_DIAMOND_BONUS'
    | 'ROLE_PROB_UPGRADE'
    | 'ROLE_LEVEL_UPGRADE'
    | 'AVATAR_BUY';
  description: string;
  deltas: {
    stars?: number;
    diamonds?: number;
    adsTickets?: number;
  };
  createdAt: string;
}

export interface DailyClaimsState {
  dayKey: string;
  starFreeClaimed: boolean;
  starAdClaimed: boolean;
  rareBoxFreeClaimed: boolean;
  rareBoxNextFreeAt: number | null; // epoch ms (bebas mengikut pelan)
  rareBoxBonusClaims: number;
  goodBoxFreeClaimed: boolean;
  goodBoxNextFreeAt: number | null; // epoch ms (bebas mengikut pelan)
  goodBoxFactProgress: number; // 0..5 sesi selesai
  goodBoxFactRequired: number; // 5
  goodBoxAdvCounter: number; // 0..9 pembukaan sejak jaminan terakhir
  goodBoxAdvGuaranteeEvery: number; // 10
  legendsBoxAdvCounter: number; // 0..4 pembukaan sejak jaminan terakhir
  legendsBoxAdvGuaranteeEvery: number; // 5
  nextDailyResetAt: number; // epoch ms
  boxHistory: BoxHistoryEntry[];
  serverNow: number;
}

export interface LuckyWheelStatus {
  canSpin: boolean;
  bonusSpins: number;
  lastSpinAt: number | null;
  nextSpinAt: number | null; // epoch ms
  serverNow: number; // epoch ms
  history: WheelHistoryEntry[];
}

export interface RoleHistoryStats {
  totalEligibleGames: number;
  counts: Record<RoleId, number>;
}

export interface ModerationAppealItem {
  id: string;
  reason: string;
  status: 'PENDING' | 'REVIEWED';
  createdAt: string;
}

export interface AccountModerationState {
  warnings: number; // 0..3
  banned: boolean;
  banReason: string | null;
  bannedAt: string | null;
  appeals: ModerationAppealItem[];
}

export interface PublicUserProfile {
  id: string;
  fullName: string;
  username: string;
  createdAt: string;
  plan: 'FREE' | 'STAR';
  planSelected: boolean;
  starPlanSource: 'PROTOTYPE' | null;
  starPlanActivatedAt: string | null;
  starPlanGrantClaimed: boolean;
  totalGames: number;
  wins: number;
  losses: number;
  stars: number;
  totalStarsEarned: number;
  diamonds: number;
  earnedDiamonds: number;
  totalDiamondsEarned: number;
  adsTickets: number;
  totalPlaytimeSeconds: number;
  activeDays: string[];
  playtimeByDay: Record<string, number>;
  inventory: Record<PowerUpId, number>;
  roleCharacters: Record<RoleId, RoleCharacterState>;
  advancedRoleCharacters: Record<AdvancedRoleId, AdvancedRoleCharacterState>;
  unlockedAdvancedRoles: AdvancedRoleId[];
  goodBoxAdvCounter: number;
  legendsBoxAdvCounter: number;
  roleHistory: RoleHistoryStats;
  moderation: AccountModerationState;
  ownedAvatars: string[];
  selectedAvatarId: string;
  starterGiftGranted: boolean;
  starterGiftVersion: number;
  dailyClaims: DailyClaimsState;
  luckyWheel: LuckyWheelStatus;
  tasks: DailyTasksState;
  notifications: NotificationDots;
  recentTransactions: EconomyTransaction[];
  winsByTeam: {
    good: number;
    evil: number;
    neutral: number;
  };
  achievements: AchievementProgress[];
  hasSeenIntroTutorial: boolean;
  hasSeenGuidebook: boolean;
  settings: UserSettings;
}

export interface RoleMetadata {
  id: RoleId;
  name: string;
  team: TeamId;
  teamLabel: string;
  shortDesc: string;
  nightOrderLabel: string;
  powerSummary: string;
  winCondition: string;
  imagePath: string | null;
}

export const BASIC_ROLES_INFO: Record<RoleId, RoleMetadata> = {
  PEMBUNUH: {
    id: 'PEMBUNUH',
    name: 'Pembunuh',
    team: 'EVIL',
    teamLabel: 'Evil Team',
    shortDesc: 'Memburu seorang penduduk kampung setiap malam.',
    nightOrderLabel: 'Langkah 1',
    powerSummary: 'Pilih seorang pemain hidup untuk dibunuh setiap malam. Jika sasaran diselamatkan oleh Doktor, sasaran akan terselamat.',
    winCondition: 'Menang apabila 2 pemain Evil hidup & 4 pemain tinggal hidup, atau 1 pemain Evil hidup & 3 pemain tinggal hidup.',
    imagePath: '/src/assets/images/role_pembunuh_1798636951391.jpg',
  },
  DOKTOR: {
    id: 'DOKTOR',
    name: 'Doktor',
    team: 'GOOD',
    teamLabel: 'Good Team',
    shortDesc: 'Melindungi nyawa seorang pemain setiap malam.',
    nightOrderLabel: 'Langkah 2',
    powerSummary: 'Pilih seorang pemain hidup untuk diselamatkan. Jika pemain itu diserang Pembunuh malam ini, mereka terselamat.',
    winCondition: 'Menang bersama Good Team apabila semua Evil Team dan Copier disingkirkan (Joker tidak perlu disingkirkan).',
    imagePath: '/src/assets/images/role_doktor_1798636953018.jpg',
  },
  DETEKTIF: {
    id: 'DETEKTIF',
    name: 'Detektif',
    team: 'GOOD',
    teamLabel: 'Good Team',
    shortDesc: 'Menembak suspek pada waktu malam dan menghalang undian pagi selagi hidup.',
    nightOrderLabel: 'Langkah 3',
    powerSummary: 'Pilih seorang pemain untuk ditembak setiap malam. Selagi Detektif hidup, tiada undian pada pagi tersebut. Good Team menang apabila semua Evil Team dan Copier disingkirkan.',
    winCondition: 'Menang bersama Good Team apabila semua Evil Team dan Copier disingkirkan (Joker tidak perlu disingkirkan).',
    imagePath: '/src/assets/images/role_detektif_1798636951370.jpg',
  },
  PERAMAL: {
    id: 'PERAMAL',
    name: 'Peramal',
    team: 'GOOD',
    teamLabel: 'Good Team',
    shortDesc: 'Berpeluang menyingkirkan Evil atau Neutral dengan satu ramalan tepat.',
    nightOrderLabel: 'Langkah 4',
    powerSummary: 'Setiap malam, Host bertanya sama ada anda mahu meramal. Jika tepat, sasaran disingkirkan. Jika salah, anda akan tersingkir.',
    winCondition: 'Menang bersama Good Team apabila semua Evil Team dan Copier disingkirkan (Joker tidak perlu disingkirkan).',
    imagePath: '/src/assets/images/role_peramal_1798636952701.jpg',
  },
  VILLAGER: {
    id: 'VILLAGER',
    name: 'Villager',
    team: 'GOOD',
    teamLabel: 'Good Team',
    shortDesc: 'Penduduk biasa yang bergantung pada pemerhatian dan undian.',
    nightOrderLabel: 'Tiada tindakan malam',
    powerSummary: 'Tiada kuasa khas pada waktu malam. Perhatikan tingkah laku pemain lain dan ambil bahagian dalam undian apabila Detektif telah tiada.',
    winCondition: 'Menang bersama Good Team apabila semua Evil Team dan Copier disingkirkan (Joker tidak perlu disingkirkan).',
    imagePath: null,
  },
  JOKER: {
    id: 'JOKER',
    name: 'Joker',
    team: 'NEUTRAL',
    teamLabel: 'Neutral Team',
    shortDesc: 'Penipu bebas yang menang jika ditembak Detektif atau diundi keluar.',
    nightOrderLabel: 'Tiada tindakan malam',
    powerSummary: 'Bukan ahli Good Team atau Evil Team. Buat pemain lain mengesyaki anda supaya Detektif menembak anda atau anda mendapat undian tertinggi.',
    winCondition: 'Menang secara individu jika ditembak Detektif atau mendapat undian tertinggi. Kalah jika dibunuh Pembunuh.',
    imagePath: null,
  },
};

export const ACHIEVEMENT_DEFS: Array<{
  id: AchievementId;
  name: string;
  description: string;
  target: number;
}> = [
  {
    id: 'guardian_of_the_village',
    name: 'Guardian of the Village',
    description: 'Menang sebagai Good Team sebanyak tiga kali.',
    target: 3,
  },
  {
    id: 'the_perfect_trick',
    name: 'The Perfect Trick',
    description: 'Menang sebagai Joker sebanyak satu kali.',
    target: 1,
  },
  {
    id: 'night_hunter',
    name: 'Night Hunter',
    description: 'Menang sebagai Evil Team sebanyak tiga kali.',
    target: 3,
  },
];

export const ALL_ADVANCED_ROLES: AdvancedRoleId[] = [
  'GUARDIAN',
  'DEVIL',
  'COPIER',
  'THIEF',
  'JUDGE',
  'ENVIOUS',
];

export const ADVANCED_RELEASE_LABEL = 'TUNGGU PERASMIAN OWNER';

export interface AdvancedRoleMetadata {
  id: AdvancedRoleId;
  name: string;
  team: TeamId;
  teamCategory: 'GOOD' | 'EVIL' | 'NEUTRAL' | 'TEMPORARY' | 'SHIFTING';
  teamLabel: string;
  shortDesc: string;
  nightOrderLabel: string;
  powerSummary: string;
  winCondition: string;
  imagePath: string;
  viewOnly?: boolean;
  releaseLabel?: string;
}

export const ADVANCED_ROLES_INFO: Record<AdvancedRoleId, AdvancedRoleMetadata> = {
  GUARDIAN: {
    id: 'GUARDIAN',
    name: 'Guardian',
    team: 'GOOD',
    teamCategory: 'GOOD',
    teamLabel: 'Good Team',
    shortDesc: 'Melindungi seorang pemain setiap malam daripada serangan Killer, tembakan Detective & ramalan Seer.',
    nightOrderLabel: 'Langkah 2',
    powerSummary:
      'Pilih seorang pemain hidup lain setiap malam untuk dilindungi (tidak boleh pilih diri sendiri atau sasaran yang sama berturut-turut). Menghalang Pembunuh, Detektif dan kesan ramalan Peramal — tetapi dipatahkan oleh Shadow Bond Devil.',
    winCondition: 'Menang bersama Good Team apabila semua Evil Team dan Copier disingkirkan (Joker tidak perlu disingkirkan).',
    imagePath: '/src/assets/images/role_guardian_1798732328127.jpg',
    viewOnly: false,
    releaseLabel: ADVANCED_RELEASE_LABEL,
  },
  DEVIL: {
    id: 'DEVIL',
    name: 'Devil',
    team: 'EVIL',
    teamCategory: 'EVIL',
    teamLabel: 'Evil Team',
    shortDesc: 'Mengikat seorang mangsa dengan Shadow Bond yang mematahkan perlindungan Guardian.',
    nightOrderLabel: 'Langkah 3',
    powerSummary:
      'Pilih seorang pemain hidup lain sebagai mangsa Shadow Bond. Jika Devil mati, mangsa terikat turut mati — KECUALI jika mangsa itulah yang membunuh Devil secara langsung. Memilih sasaran yang sama dengan Guardian memutuskan perlindungan Guardian malam itu.',
    winCondition: 'Menang bersama Evil Team apabila 2 Evil hidup & 4 pemain tinggal hidup, atau 1 Evil hidup & 3 pemain tinggal hidup.',
    imagePath: '/src/assets/images/role_devil_1798732328066.jpg',
    viewOnly: false,
    releaseLabel: ADVANCED_RELEASE_LABEL,
  },
  COPIER: {
    id: 'COPIER',
    name: 'Copier',
    team: 'NEUTRAL',
    teamCategory: 'NEUTRAL',
    teamLabel: 'Neutral Team',
    shortDesc: 'Menyalin satu sasaran kekal pada malam pertama; mengikut kematian dan keputusan menang/kalah sasaran tersebut.',
    nightOrderLabel: 'Langkah 9 (Malam 1)',
    powerSummary:
      'Pada malam pertama sahaja, pilih seorang pemain secara kekal. Jika sasaran mati, Copier turut mati. Copier mesti disingkirkan sebelum Good Team boleh menang.',
    winCondition: 'Mengikut keputusan menang atau kalah pemain yang dipilih oleh Copier.',
    imagePath: '/src/assets/images/role_copier_1798732328086.jpg',
    viewOnly: false,
    releaseLabel: ADVANCED_RELEASE_LABEL,
  },
  THIEF: {
    id: 'THIEF',
    name: 'The Thief',
    team: 'NEUTRAL',
    teamCategory: 'TEMPORARY',
    teamLabel: 'Temporary',
    shortDesc: 'Mencuri peranan pemain lain pada malam pertama sebelum mengambil alih pasukan dan kuasanya.',
    nightOrderLabel: 'Langkah 1 (Malam 1)',
    powerSummary:
      'Bertindak paling awal pada malam pertama untuk mencuri peranan pemain lain. Pemilik asal menjadi Villager. Jika memilih Villager, kedua-duanya bertukar identiti dan Villager asal pula mengambil giliran mencuri.',
    winCondition: 'Mengikut syarat kemenangan peranan dan pasukan yang dicuri.',
    imagePath: '/src/assets/images/role_thief_1798732328503.jpg',
    viewOnly: false,
    releaseLabel: ADVANCED_RELEASE_LABEL,
  },
  JUDGE: {
    id: 'JUDGE',
    name: 'The Judge',
    team: 'GOOD',
    teamCategory: 'GOOD',
    teamLabel: 'Good Team',
    shortDesc: 'Mengambil alih sistem undian apabila Detektif telah mati serta memutuskan seri tanpa risiko.',
    nightOrderLabel: 'Fasa Undian (Selepas Detektif Mati)',
    powerSummary:
      'Tiada tindakan malam. Apabila Detektif mati, Judge boleh memilih untuk menghakimi seorang pemain semasa undian (sasaran sah: Evil atau Copier). Salah hukum menyebabkan Judge mati; pilih Joker memberi kemenangan Joker. Juga pemutus seri undian.',
    winCondition: 'Menang bersama Good Team apabila semua Evil Team dan Copier disingkirkan (Joker tidak perlu disingkirkan).',
    imagePath: '/src/assets/images/role_judge_1798732329893.jpg',
    viewOnly: false,
    releaseLabel: ADVANCED_RELEASE_LABEL,
  },
  ENVIOUS: {
    id: 'ENVIOUS',
    name: 'The Envious',
    team: 'EVIL',
    teamCategory: 'SHIFTING',
    teamLabel: 'Shifting Team',
    shortDesc: 'Bermula sebagai Evil; selepas 3 malam boleh memilih pemain disayangi dan bertukar ke Good Team.',
    nightOrderLabel: 'Langkah 8 (Selepas Seer)',
    powerSummary:
      'Bermula dalam Keadaan Iri (Evil Team). Selepas 3 malam dalam keadaan ini, pilih seorang pemain hidup untuk menjadi orang disayangi dan bertukar ke Keadaan Cinta (Good Team). Jika orang disayangi mati, kembali ke Evil Team.',
    winCondition: 'Ditentukan oleh keadaan/pasukan akhir apabila permainan tamat.',
    imagePath: '/src/assets/images/role_envious_1798732328772.jpg',
    viewOnly: false,
    releaseLabel: ADVANCED_RELEASE_LABEL,
  },
};

export interface UnifiedRoleMetadata {
  id: AnyRoleId;
  name: string;
  team: TeamId;
  teamLabel: string;
  shortDesc: string;
  nightOrderLabel: string;
  powerSummary: string;
  winCondition: string;
  imagePath: string | null;
  isAdvanced?: boolean;
  viewOnly?: boolean;
  releaseLabel?: string;
}

export const ALL_ROLES_INFO: Record<AnyRoleId, UnifiedRoleMetadata> = {
  ...BASIC_ROLES_INFO,
  GUARDIAN: { ...ADVANCED_ROLES_INFO.GUARDIAN, isAdvanced: true },
  DEVIL: { ...ADVANCED_ROLES_INFO.DEVIL, isAdvanced: true },
  COPIER: { ...ADVANCED_ROLES_INFO.COPIER, isAdvanced: true },
  THIEF: { ...ADVANCED_ROLES_INFO.THIEF, isAdvanced: true },
  JUDGE: { ...ADVANCED_ROLES_INFO.JUDGE, isAdvanced: true },
  ENVIOUS: { ...ADVANCED_ROLES_INFO.ENVIOUS, isAdvanced: true },
};

export const ADVANCE_ROLES_LOCKED = [
  { id: 'GUARDIAN', name: 'Guardian', team: 'Good Team' as const, status: ADVANCED_RELEASE_LABEL },
  { id: 'DEVIL', name: 'Devil', team: 'Evil Team' as const, status: ADVANCED_RELEASE_LABEL },
  { id: 'COPIER', name: 'Copier', team: 'Neutral Team' as const, status: ADVANCED_RELEASE_LABEL },
];

export interface PublicPlayerView {
  id: string;
  name: string;
  isHuman: boolean;
  alive: boolean;
  avatarIndex: number;
  selectedAvatarId?: string;
  role?: AnyRoleId;
  originalRole?: AnyRoleId;
  team?: TeamId;
  teamLabel?: string;
  enviousState?: 'ENVIOUS' | 'LOVING';
  eliminatedAtRound?: number | null;
  eliminatedReason?: string | null;
}

export interface HostMessage {
  id: string;
  speaker: string; // 'HOST' or player name
  speakerType: 'HOST' | 'BOT' | 'SYSTEM';
  phaseLabel: string;
  text: string;
  tone?: 'neutral' | 'danger' | 'gold' | 'violet';
  timestamp: string;
}

export type MorningOutcomeKind =
  | 'ACTION'
  | 'SAVED'
  | 'SKIPPED'
  | 'ELIMINATED'
  | 'NO_ACTION'
  | 'SUCCESS'
  | 'FAILED';

export type AnyNightSequenceRole =
  | 'THIEF'
  | 'GUARDIAN'
  | 'DEVIL'
  | 'PEMBUNUH'
  | 'DOKTOR'
  | 'DETEKTIF'
  | 'PERAMAL'
  | 'COPIER'
  | 'ENVIOUS';

export interface MorningRoleReportItem {
  role: AnyNightSequenceRole;
  displayLabel: string; // KILLER, DOCTOR, DETECTIVE, SEER, GUARDIAN, etc.
  malayName: string; // Pembunuh, Doktor, Detektif, Peramal, etc.
  acted: boolean;
  eliminatedBefore: boolean;
  outcomeKind: MorningOutcomeKind;
  statusLabel: string;
  summaryText: string;
}

export interface VoteTallyItem {
  targetId: string;
  targetName: string;
  count: number;
  voters: string[];
}

export interface NightActionPrompt {
  active: boolean;
  role: AnyRoleId;
  title: string;
  instruction: string;
  canSkip: boolean;
  requiresConfirmToggle?: boolean;
  requiresPredictionTeam?: boolean;
  predictionTeams?: Array<'EVIL' | 'NEUTRAL'>;
  note?: string;
  validTargets: Array<{ id: string; name: string }>;
}

export interface JudgePromptState {
  active: boolean;
  kind: 'DECISION' | 'TIEBREAK';
  title: string;
  instruction: string;
  validTargets: Array<{ id: string; name: string }>;
}

export interface AdvancedPrivateStatus {
  doctorSelfHealUsed: boolean;
  guardianLastTargetName: string | null;
  devilBondTargetName: string | null;
  copierTargetName: string | null;
  thiefHasStolen: boolean;
  thiefStolenFromName: string | null;
  enviousState: 'ENVIOUS' | 'LOVING' | null;
  enviousNightsSpent: number;
  enviousLovedPlayerName: string | null;
  enviousBanner?: 'ENTERED_LOVING' | 'LOST_LOVE' | null;
}

export interface PowerUpClueItem {
  id: string;
  type: PowerUpId;
  round: number;
  text: string;
  direction?: string;
  letter?: string;
  createdAt: string;
}

export interface GameSummaryResult {
  winner: WinnerOutcome;
  winnerTitle: string;
  reason: string;
  userWon: boolean;
  starsEarned: number;
  message: string;
  copierWinnerName?: string | null;
  newlyUnlockedAchievements: AchievementProgress[];
  updatedProfile: PublicUserProfile;
}

export type NightTurnStatus = 'WAITING' | 'IN_PROGRESS' | 'COMPLETED' | 'SKIPPED';

export type NightSequenceRole = 'PEMBUNUH' | 'DOKTOR' | 'DETEKTIF' | 'PERAMAL';

export interface NightTurnItem {
  role: AnyNightSequenceRole;
  displayLabel: string;
  malayName: string;
  status: NightTurnStatus;
  dead?: boolean;
  statusLabel?: string;
  instruction: string;
  isMyTurn: boolean;
  wasCompletedAtRound?: number | null;
}

export interface ClientGameState {
  id: string;
  mode?: GameModeType;
  selectedAdvancedRoles?: AdvancedRoleId[];
  difficulty: DifficultyId;
  totalPlayers: number;
  rolesVerified: boolean;
  round: number;
  phase: GamePhase;
  isNight: boolean;
  detektifAlive: boolean;
  votingRequired: boolean;
  myPlayerId: string;
  myRole: AnyRoleId;
  myTeam: TeamId;
  myTeamLabel?: string;
  myAlive: boolean;
  myNightActionLog: string[];
  myPowerUpClues: PowerUpClueItem[];
  canUsePowerUpsNow: boolean;
  players: PublicPlayerView[];
  hostMessages: HostMessage[];
  lastMorningSummary: string[];
  lastMorningRoleReports: MorningRoleReportItem[];
  nightTurns: NightTurnItem[];
  activeNightRole: AnyNightSequenceRole | null;
  nightStepAwaitingHuman: boolean;
  nightStepReadyToAdvance: boolean;
  nightAllTurnsDone: boolean;
  nightTransitionMessage: string | null;
  nightPrompt: NightActionPrompt | null;
  judgePrompt?: JudgePromptState | null;
  judgeWaitingForBot?: boolean;
  judgeStatusNote?: string | null;
  advancedStatus?: AdvancedPrivateStatus | null;
  canVote: boolean;
  hasVotedThisRound: boolean;
  myVoteTargetId: string | null;
  voteTally: VoteTallyItem[];
  voteOutcomeText: string | null;
  lastVoteEliminatedId: string | null;
  reportArchive?: GameReportSection[];
  reportArchiveLocked?: boolean;
  currentNightReportKey?: string | null;
  result: GameSummaryResult | null;
  createdAt: string;
}

// Kontrak respons tindakan ekonomi
export interface WheelSpinResult {
  sliceIndex: number;
  rewardCurrency: CurrencyId;
  amount: number;
  label: string;
  method: 'FREE' | 'BONUS' | 'ADS_TICKET';
  user: PublicUserProfile;
}

export interface BoxOpenResult {
  boxId: BoxId;
  method: 'FREE' | 'BONUS' | 'DIAMOND' | 'ADS_TICKET' | 'FACT_REWARD';
  rewards: {
    stars: number;
    diamonds: number;
    adsTickets: number;
    roleCard: RoleId | null;
    roleCards?: RoleId[];
    advancedRoleCard?: AdvancedRoleCardReward | null;
    avatarAwarded?: string | null;
    avatarDuplicateBonusDiamonds?: number;
  };
  user: PublicUserProfile;
}

export type FactRewardPurpose = 'DAILY_STAR' | 'RARE_BOX' | 'GOOD_BOX' | 'LUCKY_WHEEL';

export interface FactRewardSessionView {
  sessionId: string;
  purpose: FactRewardPurpose;
  fact: {
    id: string;
    category: string;
    categoryLabel: string;
    title: string;
    content: string;
    accentHex: string;
  };
  durationSeconds: number;
  startedAtMs: number;
  serverNow: number;
  goodBoxProgress: number; // 0..5 selesai sebelum sesi ini
  goodBoxRequired: number; // 5
}

export interface FactRewardClaimResult {
  purpose: FactRewardPurpose;
  message: string;
  starsEarned?: number;
  wheelBonusAdded?: number;
  boxResult?: BoxOpenResult;
  goodBoxProgress?: number;
  goodBoxRequired?: number;
  user: PublicUserProfile;
}
