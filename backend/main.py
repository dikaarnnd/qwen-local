import os
import re
import threading
import time
from contextlib import asynccontextmanager
from typing import Literal, Optional
import json
from fastapi.responses import StreamingResponse

import psutil
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from huggingface_hub import HfApi, hf_hub_download
from llama_cpp import Llama
from pydantic import BaseModel, Field

from database import (
    delete_log,
    get_logs,
    get_recent_context,
    get_stats,
    init_db,
    insert_log,
    update_rating,
)

MODEL_CONFIGS = {
    "primary": {
        "label": "Qwen3.5-4B (Q4_K_M)",
        "repo_id": "unsloth/Qwen3.5-4B-GGUF",
        "fallback_file": "Qwen3.5-4B-Q4_K_M.gguf",
        "n_ctx": 16384,
        "n_batch": 4096,
    },
    "tool": {
        "label": "Qwen3.5-2B (Q4_K_M)",
        "repo_id": "unsloth/Qwen3.5-2B-GGUF",
        "fallback_file": "Qwen3.5-2B-Q4_K_M.gguf",
        "n_ctx": 2048,
        "n_batch": 1024,
    },
}

TOOL_PROMPTS = {
    "summarize": "Ringkas teks berikut menjadi poin-poin singkat dan padat dalam bahasa Indonesia.",
    "classify": "Klasifikasikan topik dan sentimen teks berikut dalam 1 baris singkat.",
    "extract_json": "Ekstrak entitas penting dari teks berikut ke dalam format JSON valid tanpa penjelasan tambahan.",
}

process = psutil.Process(os.getpid())
inference_lock = threading.Lock()
models: dict[str, Llama] = {}


def resolve_gguf_path(repo_id: str, fallback_file: str) -> str:
    try:
        files = HfApi().list_repo_files(repo_id)
        matches = [f for f in files if f.lower().endswith("q4_k_m.gguf")]
        filename = matches[0] if matches else fallback_file
    except Exception:
        filename = fallback_file
    return hf_hub_download(repo_id=repo_id, filename=filename)


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    for role, cfg in MODEL_CONFIGS.items():
        path = resolve_gguf_path(cfg["repo_id"], cfg["fallback_file"])
        models[role] = Llama(
            model_path=path,
            n_ctx=cfg["n_ctx"],
            n_threads=2,
            n_batch=cfg["n_batch"],
            verbose=False,
        )
    yield
    models.clear()


app = FastAPI(title="Qwen 3.5 Dual-Model API (4B Primary + 2B Tools)", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class ChatRequest(BaseModel):
    prompt: str = Field(..., min_length=1, max_length=16000)
    system_prompt: str = "Jawab singkat, akurat, dan jelas dalam bahasa Indonesia."
    model_role: Literal["primary", "tool"] = "primary"
    session_id: str = Field(default="default", min_length=1, max_length=64)
    memory_turns: int = Field(default=5, ge=0, le=15)
    max_tokens: int = Field(default=256, ge=16, le=8192)
    temperature: float = Field(default=0.7, ge=0.0, le=1.5)
    top_p: float = Field(default=0.8, ge=0.1, le=1.0)
    enable_thinking: bool = False


class ToolRequest(BaseModel):
    task: Literal["summarize", "classify", "extract_json", "custom"] = "summarize"
    text: str = Field(..., min_length=1, max_length=6000)
    instruction: Optional[str] = None
    max_tokens: int = Field(default=256, ge=16, le=1024)


class RatingRequest(BaseModel):
    rating: Optional[int] = Field(default=None, ge=0, le=1)


def count_tokens(model: Llama, text: str) -> int:
    return len(model.tokenize(text.encode("utf-8"), add_bos=False))

def parse_thinking_output(raw_text: str) -> tuple[Optional[str], str]:
    match = re.search(r"<think>(.*?)</think>", raw_text, flags=re.DOTALL)
    if match:
        thinking = match.group(1).strip() or None
        answer = re.sub(r"<think>.*?</think>", "", raw_text, flags=re.DOTALL).strip()
        return thinking, answer
    if raw_text.lstrip().startswith("<think>"):
        thinking = raw_text.lstrip()[7:].strip()
        return thinking, "_[Terpotong saat proses thinking. Naikkan Max Tokens ke 2048/4096.]_"
    return None, raw_text.strip()

def build_sliding_window_messages(
    model: Llama,
    req: ChatRequest,
    n_ctx: int,
    effective_max_tokens: int,
    user_content: str,
) -> tuple[list[dict], int]:
    available_tokens = n_ctx - effective_max_tokens - 256
    base_tokens = count_tokens(model, req.system_prompt) + count_tokens(model, user_content) + 24
    if base_tokens > available_tokens:
        raise HTTPException(
            status_code=400,
            detail=f"Prompt melebihi kapasitas konteks {n_ctx} token.",
        )

    past_turns = get_recent_context(req.session_id, req.memory_turns)
    selected_history: list[dict] = []
    used_tokens = base_tokens

    for turn in reversed(past_turns):
        turn_tokens = count_tokens(model, turn["prompt"]) + count_tokens(model, turn["response"]) + 20
        if used_tokens + turn_tokens > available_tokens:
            break
        selected_history = [
            {"role": "user", "content": turn["prompt"]},
            {"role": "assistant", "content": turn["response"]},
        ] + selected_history
        used_tokens += turn_tokens

    messages = (
        [{"role": "system", "content": req.system_prompt}]
        + selected_history
        + [{"role": "user", "content": user_content}]
    )
    return messages, used_tokens


def execute_inference(
    model: Llama,
    model_label: str,
    session_id: str,
    display_prompt: str,
    messages: list[dict],
    prompt_tokens: int,
    max_tokens: int,
    temperature: float,
    top_p: float,
) -> dict:
    with inference_lock:
        t_start = time.perf_counter()
        first_token_time: Optional[float] = None
        chunks: list[str] = []

        stream = model.create_chat_completion(
            messages=messages,
            max_tokens=max_tokens,
            temperature=temperature,
            top_p=top_p,
            stream=True,
        )

        for chunk in stream:
            delta = chunk["choices"][0].get("delta", {}).get("content", "")
            if delta:
                if first_token_time is None:
                    first_token_time = time.perf_counter()
                chunks.append(delta)

        t_end = time.perf_counter()
        if first_token_time is None:
            first_token_time = t_end

        raw_response = "".join(chunks)
        # clean_response = re.sub(r"<think>.*?</think>\s*", "", raw_response, flags=re.DOTALL).strip()
        thinking_text, clean_response = parse_thinking_output(raw_response)

        completion_tokens = max(count_tokens(model, raw_response), 1)
        ttft_ms = round((first_token_time - t_start) * 1000, 1)
        total_latency_ms = round((t_end - t_start) * 1000, 1)
        decode_sec = (t_end - first_token_time) if completion_tokens > 1 else (t_end - t_start)
        tps = round(completion_tokens / max(decode_sec, 0.001), 2)
        ram_mb = round(process.memory_info().rss / (1024 * 1024), 1)

    log_entry = insert_log(
        session_id=session_id,
        model_name=model_label,
        prompt=display_prompt,
        response=clean_response,
        ttft_ms=ttft_ms,
        tps=tps,
        total_latency_ms=total_latency_ms,
        prompt_tokens=prompt_tokens,
        completion_tokens=completion_tokens,
        ram_mb=ram_mb,
    )
    log_entry["thinking"] = thinking_text
    return log_entry


@app.get("/api/health")
def health_check():
    ready = len(models) == len(MODEL_CONFIGS)
    return {
        "status": "ready" if ready else "loading",
        "models": {k: v["label"] for k, v in MODEL_CONFIGS.items()},
        "device": "CPU (i7-5500U | 4B Primary + 2B Tools)",
        "ram_mb": round(process.memory_info().rss / (1024 * 1024), 1),
    }


@app.post("/api/chat")
def generate_chat(req: ChatRequest):
    if req.model_role not in models:
        raise HTTPException(status_code=503, detail="Model belum siap.")

    model = models[req.model_role]
    cfg = MODEL_CONFIGS[req.model_role]

    use_thinking = req.enable_thinking and req.model_role == "primary"
    switch_tag = "/think" if use_thinking else "/no_think"
    effective_max_tokens = max(req.max_tokens, 8192) if use_thinking else req.max_tokens
    user_content = f"{req.prompt}\n{switch_tag}"

    messages, prompt_tokens = build_sliding_window_messages(
        model, req, cfg["n_ctx"], effective_max_tokens, user_content
    )

    return execute_inference(
        model=model,
        model_label=cfg["label"],
        session_id=req.session_id,
        display_prompt=req.prompt,
        messages=messages,
        prompt_tokens=prompt_tokens,
        max_tokens=effective_max_tokens,
        temperature=req.temperature,
        top_p=req.top_p,
    )

@app.post("/api/chat/stream")
def generate_chat_stream(req: ChatRequest):
    if req.model_role not in models:
        raise HTTPException(status_code=503, detail="Model belum siap.")

    model = models[req.model_role]
    cfg = MODEL_CONFIGS[req.model_role]

    use_thinking = req.enable_thinking and req.model_role == "primary"
    switch_tag = "/think" if use_thinking else "/no_think"
    effective_max_tokens = max(req.max_tokens, 1024) if use_thinking else req.max_tokens
    user_content = f"{req.prompt}\n{switch_tag}"

    messages, prompt_tokens = build_sliding_window_messages(
        model, req, cfg["n_ctx"], effective_max_tokens, user_content
    )

    def event_stream():
        try:
            with inference_lock:
                t_start = time.perf_counter()
                first_token_time: Optional[float] = None
                chunks: list[str] = []

                stream = model.create_chat_completion(
                    messages=messages,
                    max_tokens=effective_max_tokens,
                    temperature=req.temperature,
                    top_p=req.top_p,
                    stream=True,
                )

                for chunk in stream:
                    delta = chunk["choices"][0].get("delta", {}).get("content", "")
                    if delta:
                        if first_token_time is None:
                            first_token_time = time.perf_counter()
                        chunks.append(delta)
                        yield f"data: {json.dumps({'type': 'token', 'content': delta})}\n\n"

                t_end = time.perf_counter()
                if first_token_time is None:
                    first_token_time = t_end

                raw_response = "".join(chunks)
                thinking_text, clean_response = parse_thinking_output(raw_response)

                completion_tokens = max(count_tokens(model, raw_response), 1)
                ttft_ms = round((first_token_time - t_start) * 1000, 1)
                total_latency_ms = round((t_end - t_start) * 1000, 1)
                decode_sec = (t_end - first_token_time) if completion_tokens > 1 else (t_end - t_start)
                tps = round(completion_tokens / max(decode_sec, 0.001), 2)
                ram_mb = round(process.memory_info().rss / (1024 * 1024), 1)

            log_entry = insert_log(
                session_id=req.session_id,
                model_name=cfg["label"],
                prompt=req.prompt,
                response=clean_response,
                ttft_ms=ttft_ms,
                tps=tps,
                total_latency_ms=total_latency_ms,
                prompt_tokens=prompt_tokens,
                completion_tokens=completion_tokens,
                ram_mb=ram_mb,
            )
            log_entry["thinking"] = thinking_text
            yield f"data: {json.dumps({'type': 'done', 'log': log_entry})}\n\n"
        except Exception as exc:
            yield f"data: {json.dumps({'type': 'error', 'detail': str(exc)})}\n\n"

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )


@app.post("/api/tools")
def run_lightweight_tool(req: ToolRequest):
    if "tool" not in models:
        raise HTTPException(status_code=503, detail="Model 2B belum siap.")

    model = models["tool"]
    cfg = MODEL_CONFIGS["tool"]
    sys_msg = (
        req.instruction.strip()
        if req.task == "custom" and req.instruction
        else TOOL_PROMPTS.get(req.task, TOOL_PROMPTS["summarize"])
    )

    prompt_tokens = count_tokens(model, sys_msg) + count_tokens(model, req.text) + 24
    if prompt_tokens > (cfg["n_ctx"] - req.max_tokens - 128):
        raise HTTPException(status_code=400, detail="Teks terlalu panjang untuk model tools 2B (max 2048 token).")

    messages = [
        {"role": "system", "content": sys_msg},
        {"role": "user", "content": req.text},
    ]

    return execute_inference(
        model=model,
        model_label=cfg["label"],
        session_id="tool_exec",
        display_prompt=f"[TOOL:{req.task.upper()}] {req.text[:120]}",
        messages=messages,
        prompt_tokens=prompt_tokens,
        max_tokens=req.max_tokens,
        temperature=0.2,
        top_p=0.8,
    )


@app.get("/api/stats")
def fetch_stats():
    current_ram = round(process.memory_info().rss / (1024 * 1024), 1)
    return get_stats(current_ram)


@app.get("/api/logs")
def fetch_logs(limit: int = 50):
    return get_logs(limit=limit)


@app.patch("/api/logs/{log_id}/rating")
def rate_log(log_id: int, body: RatingRequest):
    if not update_rating(log_id, body.rating):
        raise HTTPException(status_code=404, detail="Log tidak ditemukan.")
    return {"id": log_id, "rating": body.rating}


@app.delete("/api/logs/{log_id}")
def remove_log(log_id: int):
    if not delete_log(log_id):
        raise HTTPException(status_code=404, detail="Log tidak ditemukan.")
    return {"deleted": log_id}