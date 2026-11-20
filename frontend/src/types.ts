export interface HealthStatus {
  status: string;
  model?: string;
  models?: Record<string, string>;
  device: string;
  n_ctx?: number;
  ram_mb: number;
}

export interface Stats {
  total_requests: number;
  avg_ttft_ms: number;
  avg_tps: number;
  avg_latency_ms: number;
  total_prompt_tokens: number;
  total_completion_tokens: number;
  token_ratio: number;
  avg_ram_mb: number;
  current_ram_mb: number;
  accuracy_rate: number | null;
}

export interface ChatLog {
  id: number;
  session_id?: string;
  model_name?: string;
  prompt: string;
  response: string;
  thinking?: string | null;
  ttft_ms: number;
  tps: number;
  total_latency_ms: number;
  prompt_tokens: number;
  completion_tokens: number;
  ram_mb: number;
  rating: number | null;
  created_at: string;
}