export const CHANNEL_BASE = "/channel-partner";

export const channelPaths = {
  partners: `${CHANNEL_BASE}/partners`,
  agreements: `${CHANNEL_BASE}/agreements`,
  commissionRules: (agreementId: string) =>
    `${CHANNEL_BASE}/agreements/${agreementId}/commission-rules`,
  calculate: `${CHANNEL_BASE}/commissions/calculate`,
} as const;
