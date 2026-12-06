'use client';

import React, { useId } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import type { TaskStatus } from '../../lib/hogwarts/office-types.ts';
import { findCastlePortrait, type CharacterId, type PortraitHouse } from './character-roster.ts';

export const avatarMoodLabels = {
  focused: 'Focused',
  busy: 'Busy',
  alert: 'Alert',
  warm: 'Pleased',
  calm: 'Calm',
  offline: 'Offline',
} as const;
export type AvatarMood = keyof typeof avatarMoodLabels;

export function deriveAvatarMood(status: string, taskStatus?: TaskStatus, available = true): AvatarMood {
  if (status === 'paused' || status === 'disabled' || status === 'offline') return 'offline';
  if (status === 'error' || taskStatus === 'BLOCKED') return 'alert';
  if (taskStatus === 'IN_PROGRESS') return 'focused';
  if (!available || status === 'busy' || taskStatus === 'IN_REVIEW') return 'busy';
  if (taskStatus === 'COMPLETED') return 'warm';
  return 'calm';
}

const houseColors: Record<PortraitHouse, readonly [string, string]> = {
  Gryffindor: ['#F4BD63', '#6D2428'],
  Ravenclaw: ['#A3BCF0', '#21385F'],
  Hufflepuff: ['#E8C16A', '#6A521F'],
  Slytherin: ['#9FC8BA', '#21483D'],
  Staff: ['#D2B479', '#514465'],
};

// Portrait geometry and costume cues ported from the pinned Gemini implementation.
type HairStyle =
  | 'flowing_long'
  | 'bushy_waves'
  | 'messy_bangs'
  | 'side_part'
  | 'sleek_curtain'
  | 'tight_bun'
  | 'wild_shaggy'
  | 'receding_side'
  | 'spiky'
  | 'ponytail'
  | 'curly_neat'
  | 'wavy_long'
  | 'silky_straight';

interface PortraitSpec {
  robe: string;
  robeTrim: string;
  shirt: string;
  tieColor?: string;
  skin: string;
  skinShadow: string;
  hair: string;
  hairHighlight: string;
  hairStyle: HairStyle;
  eyeColor: string;
  browColor?: string;
  eyewear?: 'half_moon' | 'square' | 'round' | 'pince_nez' | 'horn_rimmed' | 'goggles_up' | 'loupe' | 'spectrespecs';
  hat?: 'wizard_stars' | 'emerald_witch' | 'herb_patched' | 'healer_cap';
  beard?: 'long_silver' | 'wild_bushy' | 'mustache_tuft' | 'light_mustache';
  scar?: 'lightning' | 'cheek_diagonal' | 'auror_cross' | 'burn_temple';
  freckles?: boolean;
  scarf?: boolean;
  earrings?: 'radish' | 'fang';
  badge?: 'prefect' | 'triwizard' | 'healer_cross' | 'herb_leaf' | 'muggle_gear' | 'letter_F' | 'letter_G' | 'quill' | 'lantern';
  highCollar?: boolean;
  broadShoulders?: boolean;
  bowTie?: boolean;
  wandSpark?: boolean;
  cheekySmirk?: boolean;
  sternBrows?: boolean;
  magicEye?: boolean;
}

const PORTRAIT_SPECS: Record<Exclude<CharacterId, 'dobby' | 'kreacher' | 'hedwig' | 'sorting_hat'>, PortraitSpec> = {
  dumbledore: {
    robe: '#3B2D66',
    robeTrim: '#D4AF37',
    shirt: '#4C1D4B',
    skin: '#F2D6BE',
    skinShadow: '#DCBA9E',
    hair: '#E5E7EB',
    hairHighlight: '#FFFFFF',
    hairStyle: 'flowing_long',
    eyeColor: '#38BDF8',
    eyewear: 'half_moon',
    hat: 'wizard_stars',
    beard: 'long_silver',
  },
  mcgonagall: {
    robe: '#164A37',
    robeTrim: '#C9A45C',
    shirt: '#F3EFE6',
    skin: '#F1D4BE',
    skinShadow: '#D7B39B',
    hair: '#525866',
    hairHighlight: '#9CA3AF',
    hairStyle: 'tight_bun',
    eyeColor: '#1E293B',
    eyewear: 'square',
    hat: 'emerald_witch',
    badge: 'quill',
    sternBrows: true,
  },
  hermione: {
    robe: '#1E2F53',
    robeTrim: '#CD9A5B',
    shirt: '#EDE8DC',
    tieColor: '#294D88',
    skin: '#EFCFB6',
    skinShadow: '#D5AE91',
    hair: '#704023',
    hairHighlight: '#935935',
    hairStyle: 'bushy_waves',
    eyeColor: '#4A2E1B',
    badge: 'quill',
  },
  harry: {
    robe: '#1E232B',
    robeTrim: '#7B1E24',
    shirt: '#F3EFE6',
    tieColor: '#991B1B',
    skin: '#ECCBB2',
    skinShadow: '#CFA98D',
    hair: '#141820',
    hairHighlight: '#2B3342',
    hairStyle: 'messy_bangs',
    eyeColor: '#10B981',
    eyewear: 'round',
    scar: 'lightning',
  },
  cedric: {
    robe: '#2B2B30',
    robeTrim: '#EAB308',
    shirt: '#F3EFE6',
    tieColor: '#CA8A04',
    skin: '#EECBB0',
    skinShadow: '#D1A98C',
    hair: '#5E422C',
    hairHighlight: '#7E5A3F',
    hairStyle: 'side_part',
    eyeColor: '#64748B',
    badge: 'triwizard',
  },
  snape: {
    robe: '#12151B',
    robeTrim: '#10B981',
    shirt: '#1B2028',
    skin: '#E4D5C6',
    skinShadow: '#C7B4A2',
    hair: '#0C0F14',
    hairHighlight: '#242A35',
    hairStyle: 'sleek_curtain',
    eyeColor: '#0F172A',
    highCollar: true,
    sternBrows: true,
  },
  pomfrey: {
    robe: '#2B4C59',
    robeTrim: '#34D399',
    shirt: '#F4F1EA',
    skin: '#F3D6C0',
    skinShadow: '#D7B49B',
    hair: '#9CA3AF',
    hairHighlight: '#D1D5DB',
    hairStyle: 'tight_bun',
    eyeColor: '#334155',
    hat: 'healer_cap',
    badge: 'healer_cross',
  },
  pince: {
    robe: '#432034',
    robeTrim: '#C9A45C',
    shirt: '#E7DFD2',
    skin: '#EAD0BA',
    skinShadow: '#CCA990',
    hair: '#2E3440',
    hairHighlight: '#4C566A',
    hairStyle: 'tight_bun',
    eyeColor: '#1E293B',
    eyewear: 'pince_nez',
    badge: 'quill',
    sternBrows: true,
  },
  flitwick: {
    robe: '#1D335B',
    robeTrim: '#CD9A5B',
    shirt: '#F8FAFC',
    skin: '#F1D2B8',
    skinShadow: '#D6B193',
    hair: '#D1D5DB',
    hairHighlight: '#F3F4F6',
    hairStyle: 'side_part',
    eyeColor: '#1E293B',
    beard: 'mustache_tuft',
    bowTie: true,
    wandSpark: true,
  },
  moody: {
    robe: '#3A322A',
    robeTrim: '#64748B',
    shirt: '#232830',
    skin: '#DFB99E',
    skinShadow: '#BF9579',
    hair: '#64748B',
    hairHighlight: '#94A3B8',
    hairStyle: 'wild_shaggy',
    eyeColor: '#334155',
    scar: 'auror_cross',
    magicEye: true,
    sternBrows: true,
  },
  luna: {
    robe: '#264473',
    robeTrim: '#C4B5FD',
    shirt: '#F3EFE6',
    tieColor: '#3B82F6',
    skin: '#F5DFCC',
    skinShadow: '#DCC0A9',
    hair: '#EFE097',
    hairHighlight: '#FAF3C8',
    hairStyle: 'wavy_long',
    eyeColor: '#60A5FA',
    eyewear: 'spectrespecs',
    earrings: 'radish',
  },
  ron: {
    robe: '#6F1D23',
    robeTrim: '#E6B93A',
    shirt: '#8E252C',
    skin: '#F3D2BD',
    skinShadow: '#D9AF97',
    hair: '#C94E22',
    hairHighlight: '#E86C3B',
    hairStyle: 'messy_bangs',
    eyeColor: '#38BDF8',
    freckles: true,
    scarf: true,
  },
  neville: {
    robe: '#594827',
    robeTrim: '#EAB308',
    shirt: '#E7E0D3',
    tieColor: '#CA8A04',
    skin: '#EFCFB5',
    skinShadow: '#D4AF93',
    hair: '#6E5138',
    hairHighlight: '#8B684B',
    hairStyle: 'curly_neat',
    eyeColor: '#475569',
    badge: 'herb_leaf',
  },
  hagrid: {
    robe: '#4D3320',
    robeTrim: '#8C6239',
    shirt: '#69472C',
    skin: '#E4BDA0',
    skinShadow: '#C69A7C',
    hair: '#352216',
    hairHighlight: '#543826',
    hairStyle: 'wild_shaggy',
    eyeColor: '#1E1B18',
    beard: 'wild_bushy',
    broadShoulders: true,
    badge: 'lantern',
  },
  ginny: {
    robe: '#7B1E24',
    robeTrim: '#F59E0B',
    shirt: '#F3EFE6',
    tieColor: '#B91C1C',
    skin: '#F4D4BE',
    skinShadow: '#D9B29A',
    hair: '#C0441B',
    hairHighlight: '#E36638',
    hairStyle: 'wavy_long',
    eyeColor: '#92400E',
    freckles: true,
    badge: 'triwizard',
  },
  cho: {
    robe: '#1C3563',
    robeTrim: '#CD9A5B',
    shirt: '#F3EFE6',
    tieColor: '#2563EB',
    skin: '#EED0B7',
    skinShadow: '#D2AF93',
    hair: '#141821',
    hairHighlight: '#2C3446',
    hairStyle: 'silky_straight',
    eyeColor: '#1E293B',
  },
  sprout: {
    robe: '#66522B',
    robeTrim: '#4ADE80',
    shirt: '#E2D9C8',
    skin: '#ECCBB0',
    skinShadow: '#CFA88A',
    hair: '#9CA3AF',
    hairHighlight: '#D1D5DB',
    hairStyle: 'bushy_waves',
    eyeColor: '#3F6212',
    hat: 'herb_patched',
    badge: 'herb_leaf',
  },
  lupin: {
    robe: '#4A433A',
    robeTrim: '#92795A',
    shirt: '#DED7CB',
    tieColor: '#78350F',
    skin: '#E7C7AE',
    skinShadow: '#C9A489',
    hair: '#8A735A',
    hairHighlight: '#B8A895',
    hairStyle: 'side_part',
    eyeColor: '#B45309',
    beard: 'light_mustache',
    scar: 'cheek_diagonal',
  },
  arthur: {
    robe: '#5C3927',
    robeTrim: '#C9A45C',
    shirt: '#ECE5D8',
    tieColor: '#9A3412',
    skin: '#F0CCB5',
    skinShadow: '#D4AA90',
    hair: '#C25128',
    hairHighlight: '#E06F43',
    hairStyle: 'receding_side',
    eyeColor: '#475569',
    eyewear: 'horn_rimmed',
    badge: 'muggle_gear',
  },
  molly: {
    robe: '#7B3426',
    robeTrim: '#F59E0B',
    shirt: '#F5EFE4',
    skin: '#F3D3BF',
    skinShadow: '#D9B19A',
    hair: '#B84B24',
    hairHighlight: '#D96B42',
    hairStyle: 'tight_bun',
    eyeColor: '#78350F',
  },
  bill: {
    robe: '#532520',
    robeTrim: '#D97706',
    shirt: '#292524',
    skin: '#EECBB2',
    skinShadow: '#CFA78C',
    hair: '#C54A20',
    hairHighlight: '#E56C40',
    hairStyle: 'ponytail',
    eyeColor: '#3B82F6',
    scar: 'cheek_diagonal',
    earrings: 'fang',
  },
  charlie: {
    robe: '#4C3020',
    robeTrim: '#F59E0B',
    shirt: '#78350F',
    skin: '#E5B99B',
    skinShadow: '#C69778',
    hair: '#BE4D22',
    hairHighlight: '#DE6E40',
    hairStyle: 'curly_neat',
    eyeColor: '#475569',
    scar: 'burn_temple',
    broadShoulders: true,
  },
  fred: {
    robe: '#7B1E24',
    robeTrim: '#F59E0B',
    shirt: '#991B1B',
    skin: '#F4D4BE',
    skinShadow: '#D9B29A',
    hair: '#CF5124',
    hairHighlight: '#EE7242',
    hairStyle: 'side_part',
    eyeColor: '#92400E',
    freckles: true,
    eyewear: 'goggles_up',
    badge: 'letter_F',
    cheekySmirk: true,
  },
  george: {
    robe: '#7B1E24',
    robeTrim: '#38BDF8',
    shirt: '#991B1B',
    skin: '#F4D4BE',
    skinShadow: '#D9B29A',
    hair: '#CF5124',
    hairHighlight: '#EE7242',
    hairStyle: 'side_part',
    eyeColor: '#92400E',
    freckles: true,
    eyewear: 'loupe',
    badge: 'letter_G',
    cheekySmirk: true,
  },
  percy: {
    robe: '#451A1E',
    robeTrim: '#E6B93A',
    shirt: '#F8FAFC',
    tieColor: '#991B1B',
    skin: '#F1D2BD',
    skinShadow: '#D5B098',
    hair: '#B94620',
    hairHighlight: '#DA673E',
    hairStyle: 'curly_neat',
    eyeColor: '#334155',
    eyewear: 'horn_rimmed',
    badge: 'prefect',
    sternBrows: true,
  },
  tonks: {
    robe: '#272932',
    robeTrim: '#EC4899',
    shirt: '#CA8A04',
    skin: '#F1D4BE',
    skinShadow: '#D5B29A',
    hair: '#EC4899',
    hairHighlight: '#F9A8D4',
    hairStyle: 'spiky',
    eyeColor: '#1E293B',
    cheekySmirk: true,
  },
};

function getReactionAnimation(mood: AvatarMood) {
  switch (mood) {
    case 'focused':
      return {
        y: [0, 2.2, 0],
        rotate: [0, 1.4, 0],
      };
    case 'busy':
      return {
        x: [0, -1.8, 1.8, -1.2, 1.2, 0],
        rotate: [0, -2.2, 2.2, 0],
      };
    case 'alert':
      return {
        x: [0, -2.4, 2.4, -1.6, 1.6, 0],
      };
    case 'warm':
      return {
        y: [0, -2.3, 0],
        scale: [1, 1.03, 1],
      };
    case 'calm':
      return {
        scale: [1, 1.018, 1],
      };
    case 'offline':
      return undefined;
  }
}

function getReactionTransition(mood: AvatarMood, busyDurationSeconds = 1.25) {
  switch (mood) {
    case 'focused':
      return { duration: 2.1, repeat: Infinity, ease: 'easeInOut' as const };
    case 'busy':
      return { duration: busyDurationSeconds, repeat: Infinity, ease: 'easeInOut' as const };
    case 'alert':
      return { duration: 0.85, repeat: Infinity, ease: 'easeInOut' as const };
    case 'warm':
      return { duration: 2.4, repeat: Infinity, ease: 'easeInOut' as const };
    case 'calm':
      return { duration: 3.4, repeat: Infinity, ease: 'easeInOut' as const };
    case 'offline':
      return { duration: 0.2 };
  }
}

const renderSpecialCharacter = (id: 'dobby' | 'kreacher' | 'hedwig' | 'sorting_hat', mood: AvatarMood) => {
  if (id === 'hedwig') {
    return (
      <g>
        {/* Snowy Owl body & wing barring */}
        <path d="M16 62 C16 44 21 37 32 37 C43 37 48 44 48 62 Z" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.2" />
        <path d="M21 48 L25 48 M39 48 L43 48 M20 53 L26 53 M38 53 L44 53 M28 45 L36 45" stroke="#475569" strokeWidth="1.4" strokeLinecap="round" opacity="0.55" />
        {/* Head & heart-shaped facial disc */}
        <ellipse cx="32" cy="25" rx="13" ry="12" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.2" />
        <path d="M21 25 C21 19 26 17 32 22 C38 17 43 19 43 25 C43 31 38 34 32 34 C26 34 21 31 21 25 Z" fill="#F1F5F9" stroke="#CBD5E1" strokeWidth="0.9" />
        {/* Golden amber owl eyes */}
        <circle cx="26.5" cy="24.5" r="3.6" fill="#F59E0B" />
        <circle cx="37.5" cy="24.5" r="3.6" fill="#F59E0B" />
        <circle cx="26.5" cy="24.5" r="2" fill="#0F172A" />
        <circle cx="37.5" cy="24.5" r="2" fill="#0F172A" />
        <circle cx="25.6" cy="23.6" r="0.8" fill="#FFFFFF" />
        <circle cx="36.6" cy="23.6" r="0.8" fill="#FFFFFF" />
        {/* Hooked black beak */}
        <polygon points="32,26 29.5,31.2 34.5,31.2" fill="#1E293B" />
        {/* Wax-sealed notification parchment */}
        <rect x="23" y="49" width="18" height="10" rx="1.5" fill="#F4ECD8" stroke="#C9A45C" strokeWidth="1" />
        <circle cx="32" cy="54" r="2.2" fill="#DC2626" />
      </g>
    );
  }

  if (id === 'sorting_hat') {
    return (
      <g>
        {/* Brim */}
        <ellipse cx="32" cy="49" rx="22" ry="7.5" fill="#472E1B" stroke="#C9A45C" strokeWidth="1.2" />
        <ellipse cx="32" cy="48.2" rx="18" ry="5" fill="#321F11" />
        {/* Crooked ancient cone with patches */}
        <path
          d="M15 47 L22 25 L27 11 L36 8 L39 17 L44 26 L49 47 Z"
          fill="#5C3D24"
          stroke="#2E1C0F"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        {/* Leather patch & stitches */}
        <rect x="24" y="21" width="7" height="5" rx="1" transform="rotate(-12 24 21)" fill="#734E30" stroke="#362112" strokeWidth="0.8" />
        <path d="M22 31 L42 30" stroke="#2D1B0E" strokeWidth="1.2" opacity="0.6" />
        {/* Expressive eyes & talking brim mouth */}
        <path d="M22 33 Q26 29.5 29.5 33.5" stroke="#180F08" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M35 33.5 Q38.5 29.5 42 33" stroke="#180F08" strokeWidth="2.2" strokeLinecap="round" />
        <path
          d={mood === 'warm' ? 'M23 40 Q32 45 41 40' : 'M22 41 Q32 38.5 42 41'}
          stroke="#180F08"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        {/* Hogwarts gold band */}
        <path d="M16 45 Q32 48 48 45" stroke="#C9A45C" strokeWidth="1.6" fill="none" />
      </g>
    );
  }

  if (id === 'dobby') {
    return (
      <g>
        {/* Pillowcase tunic & mismatched sock */}
        <path d="M13 63 C14 48 21 43 32 43 C43 43 50 48 51 63 Z" fill="#B5A88F" stroke="#7A6E59" strokeWidth="1" />
        <path d="M26 43 L32 51 L38 43" fill="#9E9178" />
        {/* Bright mismatched sock tucked at shoulder */}
        <path d="M40 50 L45 47 L47 54 L43 56 Z" fill="#EF4444" stroke="#FBBF24" strokeWidth="1" />
        {/* Long bat-like house-elf ears */}
        <polygon points="20,26 5,19 8,28 19,32" fill="#DFC3AA" stroke="#B6967A" strokeWidth="0.9" />
        <polygon points="44,26 59,19 56,28 45,32" fill="#DFC3AA" stroke="#B6967A" strokeWidth="0.9" />
        {/* Head */}
        <ellipse cx="32" cy="28" rx="12" ry="12.5" fill="#E3C7AE" stroke="#B6967A" strokeWidth="0.8" />
        {/* Forehead wrinkles */}
        <path d="M26 19.5 Q32 18 38 19.5" stroke="#B6967A" strokeWidth="0.9" fill="none" />
        {/* Large tennis-ball green eyes */}
        <circle cx="26.5" cy="27.5" r="3.6" fill="#FFFFFF" stroke="#8C6E54" strokeWidth="0.7" />
        <circle cx="37.5" cy="27.5" r="3.6" fill="#FFFFFF" stroke="#8C6E54" strokeWidth="0.7" />
        <circle cx="26.8" cy="27.5" r="2.2" fill="#10B981" />
        <circle cx="37.2" cy="27.5" r="2.2" fill="#10B981" />
        <circle cx="26.8" cy="27.5" r="1" fill="#064E3B" />
        <circle cx="37.2" cy="27.5" r="1" fill="#064E3B" />
        {/* Long pointed elf nose */}
        <path d="M32 28 L30.2 33.5 L33.8 33.5 Z" fill="#CFA98B" />
        {/* Mouth */}
        <path
          d={mood === 'warm' ? 'M27 36.5 Q32 39.5 37 36.5' : 'M28 37 Q32 36 36 37'}
          stroke="#6E4E35"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      </g>
    );
  }

  // Kreacher
  return (
    <g>
      {/* Dark ragged tunic & Slytherin Locket */}
      <path d="M13 63 C14 48 21 43 32 43 C43 43 50 48 51 63 Z" fill="#46423D" stroke="#2D2A26" strokeWidth="1" />
      <path d="M26 44 L32 53 L38 44" stroke="#C9A45C" strokeWidth="1.1" fill="none" />
      <ellipse cx="32" cy="54.5" rx="2.8" ry="3.4" fill="#D4AF37" stroke="#065F46" strokeWidth="0.9" />
      {/* Droopy bat ears with white hair tufts */}
      <polygon points="20,27 5,33 10,38 20,34" fill="#C7B3A0" stroke="#96816E" strokeWidth="0.9" />
      <polygon points="44,27 59,33 54,38 44,34" fill="#C7B3A0" stroke="#96816E" strokeWidth="0.9" />
      <path d="M10 31 L14 27 M54 31 L50 27" stroke="#E5E7EB" strokeWidth="2" strokeLinecap="round" />
      {/* Head */}
      <ellipse cx="32" cy="28" rx="11.5" ry="12" fill="#CEB9A6" stroke="#96816E" strokeWidth="0.8" />
      {/* White wispy ear tufts & wrinkled brow */}
      <path d="M25 20 Q32 18.5 39 20 M27 22.5 L37 22.5" stroke="#8C7662" strokeWidth="0.9" fill="none" />
      {/* Bulbous bloodshot eyes */}
      <circle cx="26.5" cy="27.5" r="3" fill="#F8FAFC" stroke="#7A6552" strokeWidth="0.8" />
      <circle cx="37.5" cy="27.5" r="3" fill="#F8FAFC" stroke="#7A6552" strokeWidth="0.8" />
      <circle cx="26.5" cy="27.5" r="1.4" fill="#334155" />
      <circle cx="37.5" cy="27.5" r="1.4" fill="#334155" />
      {/* Long snout nose & stern mouth */}
      <path d="M32 27.5 L29.5 34.5 L34.5 34.5 Z" fill="#B59D88" />
      <path d="M27.5 37.5 Q32 36 36.5 37.5" stroke="#574637" strokeWidth="1.4" strokeLinecap="round" />
    </g>
  );
};

interface CharacterAvatarProps {
  character: CharacterId;
  mood?: AvatarMood;
  reducedMotion?: boolean;
  size?: 'sm' | 'md' | 'lg';
  showBadge?: boolean;
  decorative?: boolean;
}

export function CharacterAvatar({ character, mood = 'calm', reducedMotion = false, size = 'md', showBadge = true, decorative = false }: CharacterAvatarProps) {
  const id = useId();
  const prefersReducedMotion = useReducedMotion();
  const animate = !reducedMotion && !prefersReducedMotion && mood !== 'offline';
  const portrait = findCastlePortrait(character);
  const [accent, shade] = houseColors[portrait?.house ?? 'Staff'];
  const bgGradId = `hwv-portrait-${id}`;
  const spec = character in PORTRAIT_SPECS ? PORTRAIT_SPECS[character as keyof typeof PORTRAIT_SPECS] : undefined;
  const isSpecial = character === 'dobby' || character === 'kreacher' || character === 'hedwig' || character === 'sorting_hat';

  return (
    <span className="hwv-avatar" data-mood={mood} data-motion={animate ? 'on' : 'off'} data-size={size}>
      <motion.span
        className="hwv-avatar-art"
        style={{ '--hwv-house': accent } as React.CSSProperties}
        role={decorative ? undefined : 'img'}
        aria-label={decorative ? undefined : portrait?.name}
        aria-hidden={decorative || undefined}
        initial={false}
        animate={animate ? getReactionAnimation(mood) : { x: 0, y: 0, rotate: 0, scale: 1 }}
        transition={animate ? getReactionTransition(mood) : { duration: 0 }}
      >
        <svg viewBox="0 0 64 64" aria-hidden="true" focusable="false" fill="none">
          <defs>
            <radialGradient id={bgGradId} cx="50%" cy="38%" r="68%">
              <stop offset="0%" stopColor={accent} stopOpacity="0.26" />
              <stop offset="100%" stopColor={shade} stopOpacity="0.45" />
            </radialGradient>
          </defs>
          <rect width="64" height="64" fill="#121519" />
          <rect width="64" height="64" fill={`url(#${bgGradId})`} />

          {isSpecial ? (
            renderSpecialCharacter(
              character,
              mood,
            )
          ) : spec ? (
            <g>
              {/* Back layer hair for long-haired characters */}
              {(spec.hairStyle === 'flowing_long' ||
                spec.hairStyle === 'wavy_long' ||
                spec.hairStyle === 'silky_straight') && (
                <path
                  d="M17 24 C15 36 14 48 16 56 L48 56 C50 48 49 36 47 24 Z"
                  fill={spec.hair}
                />
              )}
              {spec.hairStyle === 'bushy_waves' && (
                <path
                  d="M14 24 C10 34 11 47 16 54 L48 54 C53 47 54 34 50 24 C47 15 17 15 14 24 Z"
                  fill={spec.hair}
                />
              )}
              {spec.hairStyle === 'sleek_curtain' && (
                <path
                  d="M17 21 C15 32 15 44 18 52 L46 52 C49 44 49 32 47 21 Z"
                  fill={spec.hair}
                />
              )}
              {spec.hairStyle === 'wild_shaggy' && (
                <path
                  d="M11 24 C8 34 10 48 15 55 L49 55 C54 48 56 34 53 24 L47 14 L17 14 Z"
                  fill={spec.hair}
                />
              )}
              {spec.hairStyle === 'ponytail' && (
                <path
                  d="M41 25 C48 28 50 41 47 52 L40 50 C42 40 41 32 38 26 Z"
                  fill={spec.hair}
                />
              )}

              {/* Shoulders / Robe */}
              <path
                d={
                  spec.broadShoulders
                    ? 'M6 63 C7 45 16 40 32 40 C48 40 57 45 58 63 Z'
                    : 'M11 63 C12 46 19 42 32 42 C45 42 52 46 53 63 Z'
                }
                fill={spec.robe}
              />

              {/* Shirt V-neck / Collar & Tie */}
              {!spec.highCollar ? (
                <>
                  <polygon points="25,42 32,56 39,42" fill={spec.shirt} />
                  <path
                    d="M23 42 L29 58 M41 42 L35 58"
                    stroke={spec.robeTrim}
                    strokeWidth="2.2"
                    strokeLinecap="round"
                  />
                  {spec.tieColor && (
                    <>
                      <polygon points="30.2,44 33.8,44 34.4,57 32,60 29.6,57" fill={spec.tieColor} />
                      <line x1="30.2" y1="49" x2="33.8" y2="47.5" stroke={spec.robeTrim} strokeWidth="1.2" />
                      <line x1="30" y1="53.5" x2="34" y2="52" stroke={spec.robeTrim} strokeWidth="1.2" />
                    </>
                  )}
                  {spec.bowTie && (
                    <g fill="#F8FAFC" stroke="#94A3B8" strokeWidth="0.6">
                      <polygon points="27,44 32,46.5 27,49" />
                      <polygon points="37,44 32,46.5 37,49" />
                      <circle cx="32" cy="46.5" r="1.4" fill={spec.robeTrim} />
                    </g>
                  )}
                </>
              ) : (
                /* Snape high collar */
                <>
                  <path d="M20 42 L26 50 L32 62 L38 50 L44 42 Z" fill={spec.shirt} />
                  <path d="M19 44 L23 36 L27 45 M45 44 L41 36 L37 45" fill={spec.robe} stroke={spec.robeTrim} strokeWidth="0.7" />
                  <circle cx="32" cy="48" r="1.8" fill={spec.robeTrim} />
                </>
              )}

              {/* Scarf */}
              {spec.scarf && (
                <g>
                  <path d="M20 43 Q32 49 44 43 L42 49 Q32 54 22 49 Z" fill="#991B1B" />
                  <path d="M25 45 L27 50 M33 46.5 L34 51.5 M39 45 L38 50" stroke="#FBBF24" strokeWidth="2" />
                </g>
              )}

              {/* Dumbledore starry trim & crimson sash */}
              {character === 'dumbledore' && (
                <g>
                  <path d="M18 46 Q32 52 46 46" stroke="#D4AF37" strokeWidth="1.4" fill="none" />
                  <circle cx="21" cy="54" r="1" fill="#FDE68A" />
                  <circle cx="43" cy="54" r="1" fill="#FDE68A" />
                </g>
              )}

              {/* Neck */}
              <rect x="28" y="36" width="8" height="8" rx="3" fill={spec.skinShadow} />

              {/* Ears */}
              <ellipse cx="19.5" cy="29" rx="2.1" ry="3.4" fill={spec.skinShadow} />
              <ellipse cx="44.5" cy="29" rx="2.1" ry="3.4" fill={spec.skinShadow} />

              {/* Character Earrings (Luna radishes / Bill fang) */}
              {spec.earrings === 'radish' && (
                <g>
                  <circle cx="18.8" cy="34.2" r="2" fill="#FB7185" />
                  <path d="M18.8 31.8 L18.8 32.8" stroke="#4ADE80" strokeWidth="1.2" />
                  <circle cx="45.2" cy="34.2" r="2" fill="#FB7185" />
                  <path d="M45.2 31.8 L45.2 32.8" stroke="#4ADE80" strokeWidth="1.2" />
                </g>
              )}
              {spec.earrings === 'fang' && (
                <polygon points="18.8,31.5 17.6,36.2 20,34.5" fill="#F8FAFC" stroke="#94A3B8" strokeWidth="0.6" />
              )}

              {/* Head */}
              <path
                d="M20 26 C20 18 25 14 32 14 C39 14 44 18 44 26 C44 34.5 39 40 32 40 C25 40 20 34.5 20 26 Z"
                fill={spec.skin}
              />

              {/* Subtle Nose */}
              <path
                d={
                  character === 'snape'
                    ? 'M32 25 L30.2 31.5 L33.5 32'
                    : 'M32 26.5 L31.2 30.8 L33 31'
                }
                stroke={spec.skinShadow}
                strokeWidth="1.3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {/* Freckles */}
              {spec.freckles && (
                <g fill="#B45309" opacity="0.55">
                  <circle cx="24" cy="30.5" r="0.7" />
                  <circle cx="26" cy="31.4" r="0.65" />
                  <circle cx="25" cy="29.4" r="0.6" />
                  <circle cx="40" cy="30.5" r="0.7" />
                  <circle cx="38" cy="31.4" r="0.65" />
                  <circle cx="39" cy="29.4" r="0.6" />
                </g>
              )}

              {/* Facial Scars */}
              {spec.scar === 'lightning' && (
                <path
                  d="M35.5 17.5 L37.8 19.6 L35.8 20.6 L38 22.8"
                  stroke="#B91C1C"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
              {spec.scar === 'cheek_diagonal' && (
                <path
                  d="M23.5 29 L28.5 34.5 M36.5 24.5 L40 27"
                  stroke="#B91C1C"
                  strokeOpacity="0.65"
                  strokeWidth="1.2"
                  strokeLinecap="round"
                />
              )}
              {spec.scar === 'auror_cross' && (
                <path
                  d="M23 23 L29 33 M36 22 L41 25"
                  stroke="#991B1B"
                  strokeOpacity="0.7"
                  strokeWidth="1.3"
                  strokeLinecap="round"
                />
              )}
              {spec.scar === 'burn_temple' && (
                <path
                  d="M39.5 21.5 Q42 24 40.5 27"
                  stroke="#B45309"
                  strokeOpacity="0.6"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                />
              )}

              {/* Eyes & Eyebrows */}
              <path
                d={
                  spec.sternBrows
                    ? 'M23.5 23.2 L28.5 24.5'
                    : spec.cheekySmirk
                      ? 'M23.5 23.5 Q26 21.5 28.5 23.5'
                      : 'M23.5 23.8 Q26 22.6 28.5 23.8'
                }
                stroke={spec.browColor ?? spec.hair}
                strokeWidth="1.4"
                strokeLinecap="round"
              />
              <path
                d={
                  spec.sternBrows
                    ? 'M40.5 23.2 L35.5 24.5'
                    : 'M35.5 23.8 Q38 22.6 40.5 23.8'
                }
                stroke={spec.browColor ?? spec.hair}
                strokeWidth="1.4"
                strokeLinecap="round"
              />

              {/* Left eye */}
              <circle cx="26.2" cy="26.8" r="1.8" fill={spec.eyeColor} />
              <circle cx="25.7" cy="26.3" r="0.55" fill="#FFFFFF" />

              {/* Right eye (or Moody's Magical Eye) */}
              {spec.magicEye ? (
                <g>
                  <path d="M22 21 L43 24" stroke="#1E293B" strokeWidth="1.6" />
                  <circle cx="37.8" cy="26.6" r="3.4" fill="#94A3B8" stroke="#1E293B" strokeWidth="0.9" />
                  <circle cx="37.8" cy="26.6" r="2.3" fill="#38BDF8" />
                  <circle cx="37.8" cy="26.6" r="0.95" fill="#0F172A" />
                  <circle cx="37" cy="25.8" r="0.6" fill="#FFFFFF" />
                </g>
              ) : (
                <>
                  <circle cx="37.8" cy="26.8" r="1.8" fill={spec.eyeColor} />
                  <circle cx="37.3" cy="26.3" r="0.55" fill="#FFFFFF" />
                </>
              )}

              {/* Mouth Expression */}
              {spec.cheekySmirk ? (
                <path d="M28 34 Q33.5 36.2 37.5 32.5" stroke="#6B3F28" strokeWidth="1.5" strokeLinecap="round" />
              ) : mood === 'warm' ? (
                <path d="M27.5 33.8 Q32 37.2 36.5 33.8" stroke="#6B3F28" strokeWidth="1.5" strokeLinecap="round" />
              ) : mood === 'alert' ? (
                <ellipse cx="32" cy="34.5" rx="2" ry="1.5" fill="#6B3F28" />
              ) : (
                <path d="M28 34.4 Q32 35.4 36 34.4" stroke="#6B3F28" strokeWidth="1.4" strokeLinecap="round" />
              )}

              {/* Facial Hair / Beards */}
              {spec.beard === 'long_silver' && (
                <g>
                  <path
                    d="M21 31 C20 42 23 56 32 61 C41 56 44 42 43 31 C40 35 36 36 32 36 C28 36 24 35 21 31 Z"
                    fill="#E5E7EB"
                    stroke="#CBD5E1"
                    strokeWidth="0.7"
                  />
                  {/* Mustache */}
                  <path d="M25 32.5 Q32 30.5 39 32.5 Q35 35 32 34.2 Q29 35 25 32.5 Z" fill="#F8FAFC" />
                  {/* Golden beard clasp near bottom */}
                  <rect x="29.5" y="51" width="5" height="2" rx="0.8" fill="#D4AF37" />
                </g>
              )}
              {spec.beard === 'wild_bushy' && (
                <path
                  d="M16 30 C14 44 19 57 32 60 C45 57 50 44 48 30 C44 35 38 35 32 35 C26 35 20 35 16 30 Z"
                  fill={spec.hair}
                />
              )}
              {spec.beard === 'mustache_tuft' && (
                <g fill={spec.hair}>
                  <path d="M24 32.5 Q28 30.5 32 32.5 Q36 30.5 40 32.5 Q36 34.2 32 33.2 Q28 34.2 24 32.5 Z" />
                  <polygon points="30,37 34,37 32,41.5" />
                </g>
              )}
              {spec.beard === 'light_mustache' && (
                <path d="M26 32.2 Q32 30.8 38 32.2" stroke={spec.hair} strokeWidth="1.6" strokeLinecap="round" />
              )}

              {/* Eyewear */}
              {spec.eyewear === 'half_moon' && (
                <g stroke="#D4AF37" strokeWidth="1.3" fill="#BAE6FD" fillOpacity="0.16">
                  <path d="M22.5 26.8 A3.7 3.4 0 0 0 29.9 26.8 Z" />
                  <path d="M34.1 26.8 A3.7 3.4 0 0 0 41.5 26.8 Z" />
                  <line x1="29.9" y1="26.8" x2="34.1" y2="26.8" />
                </g>
              )}
              {spec.eyewear === 'round' && (
                <g stroke="#18181B" strokeWidth="1.4" fill="#E0F2FE" fillOpacity="0.12">
                  <circle cx="26.2" cy="26.8" r="4" />
                  <circle cx="37.8" cy="26.8" r="4" />
                  <line x1="30.2" y1="26.8" x2="33.8" y2="26.8" />
                </g>
              )}
              {spec.eyewear === 'square' && (
                <g stroke="#C9A45C" strokeWidth="1.2" fill="#E0F2FE" fillOpacity="0.12">
                  <rect x="22.4" y="24.2" width="7.4" height="5.2" rx="1" />
                  <rect x="34.2" y="24.2" width="7.4" height="5.2" rx="1" />
                  <line x1="29.8" y1="26.4" x2="34.2" y2="26.4" />
                </g>
              )}
              {spec.eyewear === 'horn_rimmed' && (
                <g stroke="#3E2723" strokeWidth="1.6" fill="#E0F2FE" fillOpacity="0.12">
                  <rect x="22.2" y="24.1" width="7.6" height="5.4" rx="1.2" />
                  <rect x="34.2" y="24.1" width="7.6" height="5.4" rx="1.2" />
                  <line x1="29.8" y1="26.2" x2="34.2" y2="26.2" />
                </g>
              )}
              {spec.eyewear === 'pince_nez' && (
                <g stroke="#D4AF37" strokeWidth="1.15" fill="none">
                  <circle cx="26.2" cy="27" r="3.2" />
                  <circle cx="37.8" cy="27" r="3.2" />
                  <path d="M29.4 26.5 Q32 24.5 34.6 26.5" />
                </g>
              )}
              {spec.eyewear === 'spectrespecs' && (
                <g strokeWidth="1.4" fillOpacity="0.22">
                  <circle cx="26.2" cy="26.8" r="4.3" stroke="#EC4899" fill="#EC4899" />
                  <circle cx="37.8" cy="26.8" r="4.3" stroke="#38BDF8" fill="#38BDF8" />
                  <line x1="30.5" y1="26.8" x2="33.5" y2="26.8" stroke="#F472B6" />
                </g>
              )}
              {spec.eyewear === 'loupe' && (
                <g>
                  <circle cx="37.8" cy="26.8" r="4" stroke="#D4AF37" strokeWidth="1.5" fill="#38BDF8" fillOpacity="0.22" />
                  <line x1="41.8" y1="26.8" x2="44.5" y2="26.8" stroke="#D4AF37" strokeWidth="1.1" />
                </g>
              )}

              {/* Front Hair Layer */}
              {spec.hairStyle === 'spiky' && (
                <path
                  d="M18 24 L15 15 L22 17 L26 9 L31 15 L37 8 L40 16 L47 13 L45 24 C40 19 24 19 18 24 Z"
                  fill={spec.hair}
                />
              )}
              {spec.hairStyle === 'messy_bangs' && (
                <path
                  d="M18 26 C18 14 25 11 32 11 C39 11 46 14 46 26 C44 21 41 19 38 22 L35 16 L31 22 L27 17 L23 22 C21 20 19 22 18 26 Z"
                  fill={spec.hair}
                />
              )}
              {spec.hairStyle === 'bushy_waves' && (
                <path
                  d="M17 26 C17 14 24 11 32 11 C40 11 47 14 47 26 C43 19 36 18 32 20 C28 18 21 19 17 26 Z"
                  fill={spec.hair}
                />
              )}
              {(spec.hairStyle === 'side_part' ||
                spec.hairStyle === 'curly_neat' ||
                spec.hairStyle === 'ponytail') && (
                <path
                  d="M19 25 C19 15 24 12 32 12 C40 12 45 15 45 25 C41 19 35 18 31 19 C26 19 22 20 19 25 Z"
                  fill={spec.hair}
                />
              )}
              {(spec.hairStyle === 'flowing_long' ||
                spec.hairStyle === 'wavy_long' ||
                spec.hairStyle === 'silky_straight' ||
                spec.hairStyle === 'sleek_curtain') && (
                <path
                  d="M18 26 C18 14 25 12 32 12 C39 12 46 14 46 26 C42 18 36 17 32 19 C28 17 22 18 18 26 Z"
                  fill={spec.hair}
                />
              )}
              {spec.hairStyle === 'tight_bun' && (
                <>
                  <circle cx="32" cy="11.5" r="5" fill={spec.hair} />
                  <path
                    d="M19 25 C19 15 25 12 32 12 C39 12 45 15 45 25 C41 18 23 18 19 25 Z"
                    fill={spec.hair}
                  />
                </>
              )}
              {spec.hairStyle === 'receding_side' && (
                <>
                  <path d="M18 26 C18 19 21 16 24 17 L22 24 Z" fill={spec.hair} />
                  <path d="M46 26 C46 19 43 16 40 17 L42 24 Z" fill={spec.hair} />
                </>
              )}
              {spec.hairStyle === 'wild_shaggy' && (
                <path
                  d="M16 25 L18 13 L26 16 L32 10 L38 15 L45 13 L48 25 C42 18 22 18 16 25 Z"
                  fill={spec.hair}
                />
              )}

              {/* Goggles on forehead (Fred) */}
              {spec.eyewear === 'goggles_up' && (
                <g>
                  <line x1="20" y1="17" x2="44" y2="17" stroke="#475569" strokeWidth="1.6" />
                  <circle cx="26.5" cy="17" r="3" fill="#38BDF8" fillOpacity="0.45" stroke="#D4AF37" strokeWidth="1.2" />
                  <circle cx="37.5" cy="17" r="3" fill="#38BDF8" fillOpacity="0.45" stroke="#D4AF37" strokeWidth="1.2" />
                </g>
              )}

              {/* Hats */}
              {spec.hat === 'wizard_stars' && (
                <g>
                  <ellipse cx="32" cy="16.5" rx="17" ry="3.2" fill="#2E2252" stroke="#D4AF37" strokeWidth="1" />
                  <path d="M21 16 L31 2 L35 5 L43 16 Z" fill="#3B2D66" stroke="#221840" strokeWidth="1" />
                  <path d="M23 14.5 Q32 16 41 14.5" stroke="#D4AF37" strokeWidth="1.5" fill="none" />
                  <circle cx="32" cy="9" r="1.1" fill="#FDE68A" />
                </g>
              )}
              {spec.hat === 'emerald_witch' && (
                <g>
                  <ellipse cx="32" cy="16" rx="17" ry="3.2" fill="#133D2D" stroke="#C9A45C" strokeWidth="0.9" />
                  <polygon points="22,16 32,2 42,16" fill="#164A37" stroke="#0E2E22" strokeWidth="1" />
                  <rect x="27" y="13.5" width="10" height="2" rx="0.5" fill="#C9A45C" />
                </g>
              )}
              {spec.hat === 'herb_patched' && (
                <g>
                  <ellipse cx="32" cy="16.5" rx="17.5" ry="3.6" fill="#8B7252" stroke="#5C4932" strokeWidth="0.9" />
                  <path d="M21 16 L24 7 L40 7 L43 16 Z" fill="#7B6244" />
                  <rect x="26" y="9.5" width="5" height="4" rx="0.7" fill="#A18868" />
                  <circle cx="40" cy="13.5" r="2.2" fill="#4ADE80" />
                </g>
              )}
              {spec.hat === 'healer_cap' && (
                <g>
                  <path d="M21 15 L25 7 L39 7 L43 15 Z" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1" />
                  <path d="M32 9 V13 M30 11 H34" stroke="#10B981" strokeWidth="1.6" strokeLinecap="round" />
                </g>
              )}

              {/* Role / Personality Badges & Props */}
              {spec.badge === 'prefect' && (
                <g>
                  <rect x="36.5" y="47" width="6.5" height="7.5" rx="1.4" fill="#991B1B" stroke="#E6B93A" strokeWidth="1" />
                  <text x="39.75" y="52.6" textAnchor="middle" fontSize="5.2" fontWeight="bold" fill="#FDE68A">P</text>
                </g>
              )}
              {spec.badge === 'letter_F' && (
                <text x="32" y="56" textAnchor="middle" fontSize="8" fontWeight="bold" fill="#FBBF24">F</text>
              )}
              {spec.badge === 'letter_G' && (
                <text x="32" y="56" textAnchor="middle" fontSize="8" fontWeight="bold" fill="#FDE68A">G</text>
              )}
              {spec.badge === 'triwizard' && (
                <circle cx="39" cy="49" r="2.5" fill="#F59E0B" stroke="#FDE68A" strokeWidth="0.9" />
              )}
              {spec.badge === 'healer_cross' && (
                <g>
                  <circle cx="39" cy="50" r="3" fill="#ECFDF5" stroke="#10B981" strokeWidth="0.9" />
                  <path d="M39 48.2 V51.8 M37.2 50 H40.8" stroke="#059669" strokeWidth="1.3" strokeLinecap="round" />
                </g>
              )}
              {spec.badge === 'herb_leaf' && (
                <path d="M39 51 C39 47 43 46 44 48 C43 51 40 52 39 51 Z" fill="#4ADE80" stroke="#166534" strokeWidth="0.7" />
              )}
              {spec.badge === 'muggle_gear' && (
                <circle cx="39" cy="50" r="2.6" fill="#C9A45C" stroke="#451A03" strokeWidth="1" strokeDasharray="1.6 1" />
              )}
              {spec.badge === 'quill' && (
                <path d="M44 55 L50 42 L48 53 Z" fill="#F4ECD8" stroke="#C9A45C" strokeWidth="0.7" />
              )}
              {spec.badge === 'lantern' && (
                <g>
                  <rect x="44" y="49" width="5" height="6.5" rx="1" fill="#F59E0B" stroke="#451A03" strokeWidth="0.9" />
                  <circle cx="46.5" cy="52.2" r="1.4" fill="#FEF3C7" />
                </g>
              )}
              {spec.wandSpark && (
                <g>
                  <line x1="45" y1="58" x2="53" y2="44" stroke="#78350F" strokeWidth="1.5" strokeLinecap="round" />
                  <circle cx="53.5" cy="43.5" r="2" fill="#FDE68A" />
                </g>
              )}
            </g>
          ) : null}
        </svg>
      </motion.span>
      {showBadge && <span className="hwv-avatar-badge">{avatarMoodLabels[mood]}</span>}
    </span>
  );
}
