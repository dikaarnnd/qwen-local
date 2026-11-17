import os
import re
import time
import psutil
from huggingface_hub import HfApi, hf_hub_download
from llama_cpp import Llama

process = psutil.Process(os.getpid())


def get_gguf_model() -> str:
    api = HfApi()
    candidate_repos = ["Qwen/Qwen3.5-2B-GGUF"]
    searched = api.list_models(
        search="Qwen3.5-2B-GGUF", sort="downloads", limit=5
    )
    candidate_repos.extend([m.id for m in searched if m.id not in candidate_repos])

    for repo_id in candidate_repos:
        try:
            files = api.list_repo_files(repo_id)
            gguf_files = [f for f in files if f.lower().endswith("q4_k_m.gguf")]
            if gguf_files:
                print(f"Mengunduh {gguf_files[0]} dari {repo_id}...")
                return hf_hub_download(repo_id=repo_id, filename=gguf_files[0])
        except Exception:
            continue
    raise RuntimeError("File GGUF Q4_K_M untuk Qwen3.5-2B tidak ditemukan.")


print("[1/3] Menyiapkan model GGUF Q4_K_M...")
t0 = time.perf_counter()
model_path = get_gguf_model()

# n_threads=2 sesuai physical core i7-5500U agar optimal di bandwidth RAM DDR3L
llm = Llama(
    model_path=model_path,
    n_ctx=2048,
    n_threads=2,
    n_batch=256,
    verbose=False,
)
load_time = time.perf_counter() - t0
ram_mb = process.memory_info().rss / (1024 * 1024)
print(f"Model siap dalam {load_time:.2f}s | RAM terpakai: {ram_mb:.0f} MB")

print("\n[2/3] Menjalankan uji inferensi...")
messages = [
    {"role": "system", "content": "Jawab singkat dan jelas dalam bahasa Indonesia."},
    # {"role": "user", "content": "Jelaskan fungsi Docker dalam 2 kalimat."},
    {"role": "user", "content": "mengapa gibran mundur dari wakil presiden?"},
]

t_gen = time.perf_counter()
output = llm.create_chat_completion(
    messages=messages,
    max_tokens=120,
    temperature=0.7,
    top_p=0.8,
)
gen_time = time.perf_counter() - t_gen

raw_response = output["choices"][0]["message"]["content"]
response = re.sub(r"<think>.*?</think>\s*", "", raw_response, flags=re.DOTALL)
usage = output["usage"]
input_tokens = usage["prompt_tokens"]
output_tokens = usage["completion_tokens"]

print("\n[3/3] Hasil & Metrik Setelah Optimasi:")
print(f"Respons : {response.strip()}")
print(f"Token   : {input_tokens} prompt + {output_tokens} output")
print(f"Durasi  : {gen_time:.2f}s ({output_tokens / gen_time:.2f} token/detik)")
print(f"Peak RAM: {process.memory_info().rss / (1024 * 1024):.0f} MB")