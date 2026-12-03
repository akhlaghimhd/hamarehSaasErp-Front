import { apiPost } from "@/api";
import type { ApiSuccessResponse } from "@/api/types";
import { channelPaths } from "./paths";

function unwrapData<T>(envelope: unknown): T {
  if (envelope && typeof envelope === "object" && "data" in envelope) {
    return (envelope as ApiSuccessResponse<T>).data;
  }
  return envelope as T;
}

export const channelService = {
  async createPartner(payload: { code: string; name: string }) {
    const envelope = await apiPost(channelPaths.partners, payload);
    return unwrapData<{ channel_partner_id: string }>(envelope);
  },

  async createAgreement(payload: {
    channel_partner_id: string;
    principal_company_id: string;
  }) {
    const envelope = await apiPost(channelPaths.agreements, {
      ...payload,
      can_sell: true,
      can_own_leads: true,
    });
    return unwrapData<{ agreement_id: string; channel_agreement_id?: string }>(envelope);
  },

  async addRule(agreementId: string, percent: number) {
    const envelope = await apiPost(channelPaths.commissionRules(agreementId), {
      commission_type: 1,
      commission_value: percent,
    });
    return unwrapData(envelope);
  },

  async calculate(payload: {
    agreement_id: string;
    source_type: string;
    source_id: string;
    base_amount: number;
  }) {
    const envelope = await apiPost(channelPaths.calculate, payload);
    return unwrapData(envelope);
  },
};
