import { calculateMatchScore } from './match-score.ts';

export function calculateMcpMatch(profile: Record<string, unknown>, property: Record<string, unknown>) {
  return calculateMatchScore({ perfil_interesse: profile }, property);
}

