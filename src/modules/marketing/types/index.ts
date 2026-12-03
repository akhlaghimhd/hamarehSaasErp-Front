export type LeadDto = {
  lead_id: string;
  display_name: string;
  company_id?: string;
  pipeline_stage_id?: string;
  status?: number;
  email?: string | null;
  phone?: string | null;
  product_variant_id?: string | null;
};

export type PipelineStageDto = {
  pipeline_stage_id: string;
  code: string;
  name: string;
  sort_order?: number;
};

export type CreateLeadPayload = {
  company_id: string;
  display_name: string;
  pipeline_stage_id: string;
  email?: string;
  phone?: string;
  product_variant_id?: string;
};
