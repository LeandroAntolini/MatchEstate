import { calculateMatchScore } from '../../src/lib/match-score.ts';

export function calculateMcpMatch(profile: Record<string, unknown>, property: Record<string, unknown>) {
  return calculateMatchScore({ perfil_interesse: profile }, property);
}
