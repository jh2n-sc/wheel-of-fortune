import { WheelWedge } from '../types/game';

export const WHEEL_WEDGES: WheelWedge[] = [
  { id: 'w-01', label: '$2,500', shortLabel: '$2500', type: 'CASH', value: 2500, color: '#D97706', textColor: '#0A192F' },
  { id: 'w-02', label: '$600', shortLabel: '$600', type: 'CASH', value: 600, color: '#2563EB', textColor: '#FFFFFF' },
  { id: 'w-03', label: '$700', shortLabel: '$700', type: 'CASH', value: 700, color: '#EA580C', textColor: '#FFFFFF' },
  { id: 'w-04', label: '$500', shortLabel: '$500', type: 'CASH', value: 500, color: '#059669', textColor: '#FFFFFF' },
  { id: 'w-05', label: 'BANKRUPT', shortLabel: 'BANKRUPT', type: 'BANKRUPT', value: 0, color: '#0F172A', textColor: '#F8FAFC' },
  { id: 'w-06', label: '$650', shortLabel: '$650', type: 'CASH', value: 650, color: '#7C3AED', textColor: '#FFFFFF' },
  { id: 'w-07', label: '$500', shortLabel: '$500', type: 'CASH', value: 500, color: '#E11D48', textColor: '#FFFFFF' },
  { id: 'w-08', label: '$800', shortLabel: '$800', type: 'CASH', value: 800, color: '#0D9488', textColor: '#FFFFFF' },
  { id: 'w-09', label: 'LOSE A TURN', shortLabel: 'LOSE TURN', type: 'LOSE_TURN', value: 0, color: '#E2E8F0', textColor: '#0F172A' },
  { id: 'w-10', label: '$700', shortLabel: '$700', type: 'CASH', value: 700, color: '#DB2777', textColor: '#FFFFFF' },
  { id: 'w-11', label: '$550', shortLabel: '$550', type: 'CASH', value: 550, color: '#2563EB', textColor: '#FFFFFF' },
  { id: 'w-12', label: 'FREE PLAY', shortLabel: 'FREE PLAY', type: 'FREE_PLAY', value: 500, color: '#10B981', textColor: '#042F2E' },
  { id: 'w-13', label: '$900', shortLabel: '$900', type: 'CASH', value: 900, color: '#DC2626', textColor: '#FFFFFF' },
  { id: 'w-14', label: '$500', shortLabel: '$500', type: 'CASH', value: 500, color: '#D97706', textColor: '#0A192F' },
  { id: 'w-15', label: '$600', shortLabel: '$600', type: 'CASH', value: 600, color: '#4F46E5', textColor: '#FFFFFF' },
  { id: 'w-16', label: '$750', shortLabel: '$750', type: 'CASH', value: 750, color: '#059669', textColor: '#FFFFFF' },
  { id: 'w-17', label: 'BANKRUPT', shortLabel: 'BANKRUPT', type: 'BANKRUPT', value: 0, color: '#0F172A', textColor: '#F8FAFC' },
  { id: 'w-18', label: '$650', shortLabel: '$650', type: 'CASH', value: 650, color: '#EA580C', textColor: '#FFFFFF' },
  { id: 'w-19', label: '$850', shortLabel: '$850', type: 'CASH', value: 850, color: '#0284C7', textColor: '#FFFFFF' },
  { id: 'w-20', label: '$500', shortLabel: '$500', type: 'CASH', value: 500, color: '#9333EA', textColor: '#FFFFFF' },
  { id: 'w-21', label: 'LOSE A TURN', shortLabel: 'LOSE TURN', type: 'LOSE_TURN', value: 0, color: '#E2E8F0', textColor: '#0F172A' },
  { id: 'w-22', label: '$600', shortLabel: '$600', type: 'CASH', value: 600, color: '#E11D48', textColor: '#FFFFFF' },
  { id: 'w-23', label: '$700', shortLabel: '$700', type: 'CASH', value: 700, color: '#0D9488', textColor: '#FFFFFF' },
  { id: 'w-24', label: '$1,000', shortLabel: '$1000', type: 'CASH', value: 1000, color: '#F59E0B', textColor: '#0A192F' },
];

export const VOWEL_COST = 250;
export const HOUSE_MINIMUM = 1000;
export const VOWELS = new Set(['A', 'E', 'I', 'O', 'U']);
export const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
