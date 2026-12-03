/** Marketing → /api/v1/marketing */
export const MARKETING_BASE = "/marketing";

export const marketingPaths = {
  leads: `${MARKETING_BASE}/leads`,
  leadQualify: (id: string) => `${MARKETING_BASE}/leads/${id}/qualify`,
  stages: `${MARKETING_BASE}/pipeline-stages`,
  sources: `${MARKETING_BASE}/lead-sources`,
} as const;
