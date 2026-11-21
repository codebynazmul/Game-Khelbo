import React, { useState } from 'react';
import { PLAYER_AVATAR_URLS, Role } from '../game/engine';

export function TitleEmblemSvg({ className = 'w-full max-w-md' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 540 165"
      className={className}
      role="img"
      aria-label="চোর ডাকাত পুলিশ বাবু — Chor Dakat Police Babu Emblem"
    >
      <defs>
        <linearGradient id="brassGold" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FDE68A" />
          <stop offset="50%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#B45309" />
        </linearGradient>
        <linearGradient id="terracottaPlaque" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#451A03" />
          <stop offset="100%" stopColor="#1C0B04" />
        </linearGradient>
      </defs>

      {/* Outer Ornamental Bengali Alpona & Brass Plaque Frame */}
      <path
        d="M 38 22 L 502 22 L 524 44 L 524 121 L 502 143 L 38 143 L 16 121 L 16 44 Z"
        fill="url(#terracottaPlaque)"
        stroke="url(#brassGold)"
        strokeWidth="3.5"
      />
      <path
        d="M 44 29 L 496 29 L 515 48 L 515 117 L 496 136 L 44 136 L 25 117 L 25 48 Z"
        fill="none"
        stroke="#F59E0B"
        strokeWidth="1"
        strokeDasharray="6 4"
        opacity="0.65"
      />

      {/* Corner Lotus / Alpona Motifs */}
      <circle cx="42" cy="44" r="6" fill="#F59E0B" />
      <circle cx="498" cy="44" r="6" fill="#F59E0B" />
      <circle cx="42" cy="121" r="6" fill="#F59E0B" />
      <circle cx="498" cy="121" r="6" fill="#F59E0B" />

      {/* Top Crown / Folded Chit Crest */}
      <g transform="translate(270, 20)">
        <polygon points="-26,0 0,-15 26,0 0,12" fill="#FEF3C7" stroke="#B45309" strokeWidth="2" />
        <circle cx="0" cy="-2" r="5" fill="#DC2626" />
      </g>

      {/* Primary Bangla Title */}
      <text
        x="270"
        y="76"
        textAnchor="middle"
        fill="#FEF3C7"
        fontFamily="'Hind Siliguri', 'Fraunces', serif"
        fontWeight="700"
        fontSize="36"
        letterSpacing="1"
      >
        চোর ডাকাত পুলিশ বাবু
      </text>

      {/* Ornamental Divider */}
      <line x1="95" y1="92" x2="445" y2="92" stroke="url(#brassGold)" strokeWidth="1.5" opacity="0.7" />
      <polygon points="270,87 277,92 270,97 263,92" fill="#F59E0B" />

      {/* English Subtitle Lockup */}
      <text
        x="270"
        y="120"
        textAnchor="middle"
        fill="#FCD34D"
        fontFamily="'Fraunces', Georgia, serif"
        fontWeight="700"
        fontSize="20"
        letterSpacing="3.5"
      >
        CHOR · DAKAT · POLICE · BABU
      </text>
    </svg>
  );
}

export function RoleIconSvg({
  role,
  className = 'w-12 h-12',
}: {
  role: Role;
  className?: string;
}) {
  switch (role) {
    case Role.BABU:
      return (
        <svg viewBox="0 0 64 64" className={className} aria-label="Babu (বাবু) Icon">
          <circle cx="32" cy="32" r="30" fill="#291507" stroke="#F59E0B" strokeWidth="2.5" />
          <rect x="20" y="10" width="24" height="17" rx="3" fill="#1E1B18" stroke="#FCD34D" strokeWidth="2" />
          <rect x="20" y="22" width="24" height="4" fill="#F59E0B" />
          <path d="M12 27 Q32 30 52 27" stroke="#FCD34D" strokeWidth="4" strokeLinecap="round" fill="none" />
          <circle cx="32" cy="40" r="11" fill="#FDE68A" />
          <circle cx="37" cy="38" r="4.5" fill="none" stroke="#F59E0B" strokeWidth="2.2" />
          <path d="M41 40 Q44 47 40 53" stroke="#F59E0B" strokeWidth="1.5" fill="none" />
          <circle cx="27" cy="38" r="1.8" fill="#291507" />
          <path d="M23 45 Q28 42 32 45 Q36 42 41 45" stroke="#451A03" strokeWidth="2.8" strokeLinecap="round" fill="none" />
        </svg>
      );

    case Role.POLICE:
      return (
        <svg viewBox="0 0 64 64" className={className} aria-label="Police (পুলিশ) Icon">
          <circle cx="32" cy="32" r="30" fill="#0F1E36" stroke="#3B82F6" strokeWidth="2.5" />
          <path d="M14 25 L20 13 L44 13 L50 25 Z" fill="#1D4ED8" stroke="#93C5FD" strokeWidth="2" />
          <path d="M13 25 Q32 31 51 25" fill="#0F172A" stroke="#60A5FA" strokeWidth="2.5" />
          <polygon points="32,15 35,19 32,23 29,19" fill="#FBBF24" />
          <circle cx="32" cy="41" r="11" fill="#FDE68A" />
          <circle cx="27.5" cy="39" r="1.8" fill="#0F172A" />
          <circle cx="36.5" cy="39" r="1.8" fill="#0F172A" />
          <path d="M24 45 L40 45" stroke="#1E293B" strokeWidth="3" strokeLinecap="round" />
        </svg>
      );

    case Role.DAKAT:
      return (
        <svg viewBox="0 0 64 64" className={className} aria-label="Dakat (ডাকাত) Icon">
          <circle cx="32" cy="32" r="30" fill="#2D0C0C" stroke="#EF4444" strokeWidth="2.5" />
          <circle cx="32" cy="36" r="13" fill="#FCD34D" />
          <path d="M18 29 Q32 22 46 29 L45 20 Q32 15 19 20 Z" fill="#DC2626" stroke="#FCA5A5" strokeWidth="1.5" />
          <path d="M46 25 L54 21 L52 29 Z" fill="#DC2626" />
          <path d="M23 32 L29 34" stroke="#450A0A" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M41 32 L35 34" stroke="#450A0A" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="27" cy="36" r="2" fill="#450A0A" />
          <circle cx="37" cy="36" r="2" fill="#450A0A" />
          <path d="M18 43 Q26 39 32 44 Q38 39 46 43" stroke="#1C1917" strokeWidth="3.5" strokeLinecap="round" fill="none" />
        </svg>
      );

    case Role.CHOR:
      return (
        <svg viewBox="0 0 64 64" className={className} aria-label="Chor (চোর) Icon">
          <circle cx="32" cy="32" r="30" fill="#06281E" stroke="#10B981" strokeWidth="2.5" />
          <path d="M18 32 Q32 12 46 32 Z" fill="#111827" stroke="#34D399" strokeWidth="1.5" />
          <circle cx="32" cy="36" r="12" fill="#FDE68A" />
          <rect x="19" y="29" width="26" height="9" rx="4.5" fill="#111827" stroke="#10B981" strokeWidth="1.5" />
          <circle cx="27" cy="33.5" r="2.2" fill="#34D399" />
          <circle cx="37" cy="33.5" r="2.2" fill="#34D399" />
          <path d="M27 43 Q33 46 38 41" stroke="#064E3B" strokeWidth="2.2" strokeLinecap="round" fill="none" />
          <circle cx="48" cy="48" r="7" fill="#D97706" stroke="#FEF3C7" strokeWidth="1.5" />
          <text x="48" y="51" textAnchor="middle" fill="#FEF3C7" fontSize="9" fontWeight="bold">৳</text>
        </svg>
      );
  }
}

/**
 * Renders one of the 4 custom retro cartoon character icons uploaded by the user.
 */
export function AvatarIconSvg({
  avatarId,
  className = 'w-9 h-9',
}: {
  avatarId: string;
  className?: string;
}) {
  const [imgError, setImgError] = useState(false);

  const palette: Record<string, { bg: string; ring: string }> = {
    zamindar: { bg: '#F5EFE1', ring: '#F59E0B' },
    rahim: { bg: '#FFFFFF', ring: '#38BDF8' },
    karim: { bg: '#FDF8F0', ring: '#34D399' },
    jabbar: { bg: '#83ACA6', ring: '#FB7185' },
  };
  const p = palette[avatarId] ?? palette.zamindar;
  const imgUrl = PLAYER_AVATAR_URLS[avatarId] ?? PLAYER_AVATAR_URLS.zamindar;

  if (imgError) {
    return (
      <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
        <circle cx="24" cy="24" r="22" fill={p.bg} stroke={p.ring} strokeWidth="3" />
        <circle cx="24" cy="21" r="8" fill="#FDE68A" />
      </svg>
    );
  }

  return (
    <div
      className={`relative rounded-full overflow-hidden shrink-0 flex items-center justify-center ${className}`}
      style={{
        backgroundColor: p.bg,
        border: `2px solid ${p.ring}`,
      }}
    >
      <img
        src={imgUrl}
        alt={`Player Character Icon (${avatarId})`}
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className="w-full h-full object-cover"
      />
    </div>
  );
}
