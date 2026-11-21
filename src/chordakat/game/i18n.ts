import { BotDifficulty, GameMode, Role } from './engine';

export type Language = 'en' | 'bn';

export const ROLE_METADATA: Record<
  Role,
  {
    nameEn: string;
    nameBn: string;
    pointsLabel: string;
    colorHex: string;
  }
> = {
  [Role.BABU]: {
    nameEn: 'Babu',
    nameBn: 'বাবু',
    pointsLabel: '1000',
    colorHex: '#F59E0B',
  },
  [Role.POLICE]: {
    nameEn: 'Police',
    nameBn: 'পুলিশ',
    pointsLabel: '800',
    colorHex: '#3B82F6',
  },
  [Role.DAKAT]: {
    nameEn: 'Dakat',
    nameBn: 'ডাকাত',
    pointsLabel: '500',
    colorHex: '#EF4444',
  },
  [Role.CHOR]: {
    nameEn: 'Chor',
    nameBn: 'চোর',
    pointsLabel: '0 / 800',
    colorHex: '#10B981',
  },
};

export interface I18nStrings {
  subtitle: string;
  howToPlay: string;
  statsAndHistory: string;
  settings: string;
  androidSource: string;
  editNameBtn: string;
  playVsBots: string;
  onlineMultiplayer: string;
  setupMatch: string;
  roundLabel: string;
  scoreLabel: string;
  timerLabel: string;
  holdToPeek: string;
  peekingNow: string;
  confirmPeek: string;
  waitingOthersPeek: string;
  babuCommandBanner: string;
  orderInvestigation: string;
  policeTurnBot: string;
  policeTurnHuman: string;
  policeTurnOtherHuman: string;
  chorCaughtTitle: string;
  chorEscapedTitle: string;
  viewScoreboard: string;
  nextRound: string;
  finishMatch: string;
  onlineLobbyTitle: string;
  onlineLobbySub: string;
  roleLockedNotice: string;
  your6DigitCode: string;
  joinWithCodeLabel: string;
  joinRoomBtn: string;
  roundsCount: string;
  startOnlineMatchBtn: string;
  modeLabel: string;
  timerToggle: string;
  startConfiguredMatch: string;
  clearHistory: string;
  totalGames: string;
  winRate: string;
  bestScore: string;
  mostPlayedRole: string;
  noHistoryYet: string;
  languageLabel: string;
  soundToggle: string;
  musicToggle: string;
  vibrationToggle: string;
  pauseTitle: string;
  resumeGame: string;
  restartMatch: string;
  backToTitle: string;
  winnerPodiumTitle: string;
  playAgain: string;
}

export const STRINGS: Record<Language, I18nStrings> = {
  en: {
    subtitle: 'Traditional South Asian 4-Player Paper-Chit Party Game · Village Mela Tabletop',
    howToPlay: 'How to Play',
    statsAndHistory: 'Stats & History',
    settings: 'Settings',
    androidSource: 'Android Kotlin Source',
    editNameBtn: 'Edit Name',
    playVsBots: '▶ Play vs AI Bots',
    onlineMultiplayer: '🌐 6-Digit Multiplayer',
    setupMatch: '⚙️ Match Setup',
    roundLabel: 'ROUND',
    scoreLabel: 'YOUR SCORE',
    timerLabel: 'TIMER',
    holdToPeek: 'Hold to Peek Your Chit',
    peekingNow: 'Peeking at Chit...',
    confirmPeek: 'I Saw My Role · Continue',
    waitingOthersPeek: 'Waiting for Others...',
    babuCommandBanner: '"Police! Catch the Chor!"',
    orderInvestigation: 'Order Police Investigation',
    policeTurnBot: 'is inspecting the two suspects...',
    policeTurnHuman: 'You are Police! Tap the Chor below or on the table:',
    policeTurnOtherHuman: 'is choosing which suspect is the Chor...',
    chorCaughtTitle: '🎉 Chor Caught Red-Handed! (+800 Police)',
    chorEscapedTitle: '💨 Chor Escaped with the Loot! (+800 Chor)',
    viewScoreboard: 'View Round Scoreboard',
    nextRound: 'Deal Next Round Chits',
    finishMatch: 'View Final Podium',
    onlineLobbyTitle: 'Online Multiplayer · 6-Digit Room Code',
    onlineLobbySub:
      '1st player gets a 6-digit code. Friends enter the same code to join; unjoined seats are auto-filled by AI Bots!',
    roleLockedNotice: 'Role is dealt by chit & cannot be changed',
    your6DigitCode: 'Your 6-Digit Room Code',
    joinWithCodeLabel: "Have a Friend's 6-Digit Code?",
    joinRoomBtn: 'Join Room',
    roundsCount: 'Match Length',
    startOnlineMatchBtn: 'Start Multiplayer Table',
    modeLabel: 'Game Mode',
    timerToggle: '15s Police Decision Timer',
    startConfiguredMatch: 'Start Match →',
    clearHistory: 'Clear History',
    totalGames: 'Total Matches',
    winRate: 'Win Rate',
    bestScore: 'Best Score',
    mostPlayedRole: 'Top Role',
    noHistoryYet: 'No completed matches yet. Finish a match to record statistics!',
    languageLabel: 'Language (ভাষা)',
    soundToggle: 'Sound Effects (SFX)',
    musicToggle: 'Village Mela Ambience',
    vibrationToggle: 'Haptic Vibration',
    pauseTitle: 'Match Paused',
    resumeGame: '▶ Resume Match',
    restartMatch: '↻ Restart Match',
    backToTitle: 'Title Screen',
    winnerPodiumTitle: 'VILLAGE MELA GRAND CHAMPION',
    playAgain: '▶ Play Another Match',
  },
  bn: {
    subtitle: 'ঐতিহ্যবাহী ৪-খেলোয়াড়ের কাগজের চিরকুটের খেলা · গ্রাম্য মেলার আড্ডা',
    howToPlay: 'খেলার নিয়ম',
    statsAndHistory: 'পরিসংখ্যান ও ইতিহাস',
    settings: 'সেটিংস',
    androidSource: 'Android Kotlin কোড',
    editNameBtn: 'নাম পরিবর্তন',
    playVsBots: '▶ এআই বটের সাথে খেলুন',
    onlineMultiplayer: '🌐 ৬-ডিজিট মাল্টিপ্লেয়ার',
    setupMatch: '⚙️ ম্যাচ সেটআপ',
    roundLabel: 'রাউন্ড',
    scoreLabel: 'আপনার স্কোর',
    timerLabel: 'সময়',
    holdToPeek: 'চিরকুট দেখতে চেপে ধরুন',
    peekingNow: 'চিরকুট দেখা হচ্ছে...',
    confirmPeek: 'দেখেছি · পরের ধাপ',
    waitingOthersPeek: 'অন্যদের অপেক্ষায়...',
    babuCommandBanner: '"পুলিশ! চোরকে খুঁজে বের করো!"',
    orderInvestigation: 'পুলিশকে তদন্তের আদেশ দিন',
    policeTurnBot: 'সন্দেহভাজনদের পর্যবেক্ষণ করছে...',
    policeTurnHuman: 'আপনি পুলিশ! নিচের বা টেবিলের চোরকে চিহ্নিত করুন:',
    policeTurnOtherHuman: 'কে চোর তা নির্বাচন করছেন...',
    chorCaughtTitle: '🎉 চোর হাতেনাতে ধরা পড়েছে! (+৮০০ পুলিশ)',
    chorEscapedTitle: '💨 চোর পালিয়ে গেছে! (+৮০০ চোর)',
    viewScoreboard: 'রাউন্ড স্কোরবোর্ড দেখুন',
    nextRound: 'পরবর্তী রাউন্ডের চিরকুট দিন',
    finishMatch: 'চূড়ান্ত ফলাফল দেখুন',
    onlineLobbyTitle: 'অনলাইন মাল্টিপ্লেয়ার · ৬ সংখ্যার রুম কোড',
    onlineLobbySub:
      '১ম খেলোয়াড় ৬ সংখ্যার কোড পাবেন। বন্ধুরা একই কোড দিয়ে যোগ দেবে; ফাঁকা আসনে এআই বট খেলবে!',
    roleLockedNotice: 'চরিত্র চিরকুটের মাধ্যমে নির্ধারিত এবং পরিবর্তনযোগ্য নয়',
    your6DigitCode: 'আপনার ৬-সংখ্যার রুম কোড',
    joinWithCodeLabel: 'বন্ধুর ৬-সংখ্যার কোড আছে?',
    joinRoomBtn: 'রুমে যোগ দিন',
    roundsCount: 'রাউন্ড সংখ্যা',
    startOnlineMatchBtn: 'মাল্টিপ্লেয়ার ম্যাচ শুরু করুন',
    modeLabel: 'গেম মোড',
    timerToggle: '১৫ সেকেন্ডের পুলিশ টাইমার',
    startConfiguredMatch: 'ম্যাচ শুরু করুন →',
    clearHistory: 'ইতিহাস মুছুন',
    totalGames: 'মোট ম্যাচ',
    winRate: 'জয়ের হার',
    bestScore: 'সর্বোচ্চ স্কোর',
    mostPlayedRole: 'সর্বাধিক চরিত্র',
    noHistoryYet: 'এখনও কোনো ম্যাচ শেষ হয়নি। পরিসংখ্যান দেখতে একটি ম্যাচ সম্পন্ন করুন!',
    languageLabel: 'ভাষা (Language)',
    soundToggle: 'সাউন্ড ইফেক্টস',
    musicToggle: 'মেলার আবহ সংগীত',
    vibrationToggle: 'ভাইব্রেশন',
    pauseTitle: 'খেলা বিরতি',
    resumeGame: '▶ খেলায় ফিরুন',
    restartMatch: '↻ নতুন করে শুরু করুন',
    backToTitle: 'টাইটেল স্ক্রিন',
    winnerPodiumTitle: 'গ্রাম্য মেলার সেরা বিজয়ী',
    playAgain: '▶ আবার খেলুন',
  },
};

export function formatBilingualRoleName(role: Role): string {
  const meta = ROLE_METADATA[role];
  return `${meta.nameBn} (${meta.nameEn})`;
}

export function formatRoleName(role: Role, lang: Language): string {
  const meta = ROLE_METADATA[role];
  return lang === 'bn' ? meta.nameBn : meta.nameEn;
}

export function formatMode(mode: GameMode, lang: Language): string {
  if (mode === GameMode.ONLINE_MULTIPLAYER) {
    return lang === 'bn' ? 'অনলাইন মাল্টিপ্লেয়ার' : 'Online Multiplayer';
  }
  if (mode === GameMode.PASS_AND_PLAY) {
    return lang === 'bn' ? 'পাস অ্যান্ড প্লে' : 'Pass & Play';
  }
  return lang === 'bn' ? 'এআই বটের সাথে' : 'Single Player vs AI';
}

export function formatDifficulty(difficulty: BotDifficulty, lang: Language): string {
  if (lang === 'bn') {
    if (difficulty === BotDifficulty.EASY) return 'সহজ এআই';
    if (difficulty === BotDifficulty.HARD) return 'কঠিন এআই';
    return 'মাঝারি এআই';
  }
  return `${difficulty} AI`;
}
