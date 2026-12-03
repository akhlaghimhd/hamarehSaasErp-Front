import { apiGet, apiPost } from "@/api";
import type { ApiSuccessResponse } from "@/api/types";
import { marketingPaths } from "./paths";
import type { CreateLeadPayload, LeadDto, PipelineStageDto } from "../types";

function unwrapData<T>(envelope: unknown): T {
  if (envelope && typeof envelope === "object" && "data" in envelope) {
    return (envelope as ApiSuccessResponse<T>).data;
  }
  return envelope as T;
}

function asArray<T>(data: T[] | { data?: T[] } | null | undefined): T[] {
  if (Array.isArray(data)) return data;
  if (data && typeof data === "object" && Array.isArray((data as { data?: T[] }).data)) {
    return (data as { data: T[] }).data;
  }
  return [];
}

export const marketingService = {
  async listLeads(companyId?: string): Promise<LeadDto[]> {
    const envelope = await apiGet(marketingPaths.leads, {
      params: companyId ? { company_id: companyId } : undefined,
    });
    return asArray(unwrapData<LeadDto[] | { data?: LeadDto[] }>(envelope));
  },

  async createStage(payload: { code: string; name: string }): Promise<PipelineStageDto> {
    const envelope = await apiPost(marketingPaths.stages, payload);
    return unwrapData<PipelineStageDto>(envelope);
  },

  async createLead(payload: CreateLeadPayload): Promise<LeadDto> {
    const envelope = await apiPost(marketingPaths.leads, {
      company_id: payload.company_id.trim(),
      display_name: payload.display_name.trim(),
      pipeline_stage_id: payload.pipeline_stage_id.trim(),
      email: payload.email?.trim() || undefined,
      phone: payload.phone?.trim() || undefined,
      product_variant_id: payload.product_variant_id?.trim() || undefined,
    });
    return unwrapData<LeadDto>(envelope);
  },

  async qualify(leadId: string): Promise<LeadDto> {
    const envelope = await apiPost(marketingPaths.leadQualify(leadId), {});
    return unwrapData<LeadDto>(envelope);
  },
};
