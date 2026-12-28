'use client';

import { RatingInput } from '@/components/ui/rating-input';
import type { Rating } from '@/types/rating';

interface RatingControlProps {
  label: string;
  value: Rating | null;
  onChange: (rating: Rating) => void;
  disabled?: boolean;
  size?: 'sm' | 'md';
}

function RatingControl({ label, value, onChange, disabled, size = 'md' }: RatingControlProps) {
  return (
    <RatingInput
      label={label}
      value={value}
      onChange={onChange}
      disabled={disabled}
      size={size}
    />
  );
}

export { RatingControl };
