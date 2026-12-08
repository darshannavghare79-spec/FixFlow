import type { Complaint, UserProfile } from '@/types/database';
import { computeTechnicianWorkloadMap } from '@/utils/dashboardMetrics';

export type AvailabilityTier = 'Available' | 'Moderate Load' | 'High Load';

export interface TechnicianRecommendation {
  technician: UserProfile;
  skillMatch: boolean;
  matchedSkills: string[];
  activeTaskCount: number;
  inProgressCount: number;
  pendingPartsCount: number;
  availability: AvailabilityTier;
  score: number;
  reasons: string[];
}

function normalizeTokens(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 2 && !['and', 'the', 'for'].includes(token));
}

function doesSkillMatchCategory(skill: string, category: string): boolean {
  const sLower = skill.toLowerCase().trim();
  const cLower = category.toLowerCase().trim();
  if (!sLower || !cLower) return false;
  if (sLower === cLower || cLower.includes(sLower) || sLower.includes(cLower)) return true;

  const skillTokens = normalizeTokens(skill);
  const categoryTokens = new Set(normalizeTokens(category));
  return skillTokens.some((tok) => categoryTokens.has(tok));
}

export function getAvailabilityTier(activeCount: number): AvailabilityTier {
  if (activeCount <= 1) return 'Available';
  if (activeCount <= 3) return 'Moderate Load';
  return 'High Load';
}

/**
 * Ranks organization technicians using skill alignment, availability tier,
 * and live active workload. Outputs transparent reasons; Admin makes the final choice.
 */
export function recommendTechnicians(params: {
  technicians: UserProfile[];
  activeComplaints: Array<Pick<Complaint, 'assigned_technician_id' | 'status'>>;
  complaintCategory: string;
}): TechnicianRecommendation[] {
  const workloadMap = computeTechnicianWorkloadMap(
    params.technicians,
    params.activeComplaints
  );

  const recommendations = params.technicians
    .filter((user) => user.role === 'Technician')
    .map((tech) => {
      const workload = workloadMap.get(tech.id) ?? {
        technicianId: tech.id,
        activeCount: 0,
        inProgressCount: 0,
        pendingPartsCount: 0,
      };

      const matchedSkills = (tech.skills ?? []).filter((skill) =>
        doesSkillMatchCategory(skill, params.complaintCategory)
      );
      const skillMatch = matchedSkills.length > 0;
      const availability = getAvailabilityTier(workload.activeCount);

      // Transparent scoring: skill alignment (+50), availability bonus (+30 / +15 / +0), workload penalty (-8 per active task)
      let score = 0;
      const reasons: string[] = [];

      if (skillMatch) {
        score += 50;
        reasons.push(`Matches skill (${matchedSkills.join(', ')})`);
      } else {
        reasons.push('General technician (no direct category skill match)');
      }

      if (availability === 'Available') {
        score += 30;
      } else if (availability === 'Moderate Load') {
        score += 15;
      }

      score -= workload.activeCount * 8;
      reasons.push(
        `${availability} (${workload.activeCount} active ${workload.activeCount === 1 ? 'task' : 'tasks'})`
      );

      return {
        technician: tech,
        skillMatch,
        matchedSkills,
        activeTaskCount: workload.activeCount,
        inProgressCount: workload.inProgressCount,
        pendingPartsCount: workload.pendingPartsCount,
        availability,
        score,
        reasons,
      };
    });

  return recommendations.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.activeTaskCount !== b.activeTaskCount) return a.activeTaskCount - b.activeTaskCount;
    return a.technician.name.localeCompare(b.technician.name);
  });
}
