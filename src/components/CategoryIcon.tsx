import { BookOpen, Coins, Cpu, Landmark } from 'lucide-react';
import type { CategoryId } from '../types/links';

interface CategoryIconProps {
  category: CategoryId;
  className?: string;
}

export function CategoryIcon({ category, className = 'h-4 w-4' }: CategoryIconProps) {
  switch (category) {
    case 'macro':
      return <Landmark className={className} aria-hidden="true" />;
    case 'etf-gold':
      return <Coins className={className} aria-hidden="true" />;
    case 'industry-tools':
      return <Cpu className={className} aria-hidden="true" />;
    case 'knowledge-base':
      return <BookOpen className={className} aria-hidden="true" />;
  }
}
