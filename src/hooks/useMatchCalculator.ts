import { useCallback } from 'react';
import { calculateMatchScore } from '../lib/match-score';

export { calculateMatchScore } from '../lib/match-score';

export function useMatchCalculator() {
  const calculate = useCallback(calculateMatchScore, []);
  return { calculateMatchScore: calculate };
}
