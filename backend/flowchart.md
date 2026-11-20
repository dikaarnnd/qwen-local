```mermaid
flowchart TD
    Start(["Request Masuk: endpoint chat atau chat-stream"]) --> Input[/"Input ChatRequest: prompt, model_role, memory_turns, max_tokens, enable_thinking"/]

    subgraph S1 ["1. Validasi dan Konfigurasi Model"]
        Input --> ValPydantic{"Lolos Validasi Pydantic? prompt max 16k char, max_tokens 16-8192"}
        ValPydantic -- "Tidak" --> Err422(["Output Error: HTTP 422 Unprocessable Entity"])
        ValPydantic -- "Ya" --> CheckModel{"model_role tersedia di models?"}
        CheckModel -- "Tidak" --> Err503(["Output Error: HTTP 503 Model Belum Siap"])
        CheckModel -- "Ya" --> LoadCfg["Ambil MODEL_CONFIGS: primary n_ctx 16384 atau tool n_ctx 1024"]
        LoadCfg --> CheckThink{"enable_thinking True AND role primary?"}
        CheckThink -- "Ya" --> SetThink["Tag: think | effective_max_tokens = max(max_tokens, 1024)"]
        CheckThink -- "Tidak" --> SetNoThink["Tag: no_think | effective_max_tokens = max_tokens"]
    end

    subgraph S2 ["2. Alokasi Budget Konteks dan Sliding Window"]
        SetThink --> CalcBudget["Hitung Kuota Input: available_tokens = n_ctx - effective_max_tokens - 256"]
        SetNoThink --> CalcBudget
        CalcBudget --> CalcBase["Hitung Token Dasar: base_tokens = tokens(system) + tokens(prompt + tag) + 24"]
        CalcBase --> CheckBase{"base_tokens > available_tokens?"}
        CheckBase -- "Ya" --> Err400(["Output Error: HTTP 400 Kapasitas Konteks Tidak Cukup"])
        CheckBase -- "Tidak" --> FetchHist[/"Ambil past_turns dari SQLite sesuai memory_turns"/]
        FetchHist --> InitUsed["used_tokens = base_tokens"]
        InitUsed --> LoopHist{"Ada riwayat turn berikutnya dari terbaru?"}
        LoopHist -- "Ya" --> CalcTurn["turn_tokens = tokens(turn.prompt) + tokens(turn.response) + 20"]
        CalcTurn --> CheckFit{"used_tokens + turn_tokens <= available_tokens?"}
        CheckFit -- "Ya" --> AddHist["Masukkan turn ke history, used_tokens += turn_tokens"]
        AddHist --> LoopHist
        CheckFit -- "Tidak, potong sisa riwayat" --> BuildMsg
        LoopHist -- "Tidak" --> BuildMsg["Susun Final Messages: system + history + user_content"]
    end

    subgraph S3 ["3. Eksekusi Model llama.cpp"]
        BuildMsg --> Lock["Acquire inference_lock Antrean Single-Thread"]
        Lock --> Prefill["Fase Prefill: Proses prompt_tokens per n_batch dan catat TTFT"]
        Prefill --> Decode["Fase Decode: Generate 1 token output berdasarkan temperature dan top_p"]
        Decode --> StreamOut[/"Stream SSE delta token jika mode stream"/]
        StreamOut --> CheckStop{"Token EOS atau total token == effective_max_tokens?"}
        CheckStop -- "Belum" --> Decode
        CheckStop -- "Selesai" --> CalcMetrics["Release lock, hitung TPS, total_latency_ms, dan RAM"]
    end

    subgraph S4 ["4. Post-Processing dan Output"]
        CalcMetrics --> ParseThink{"Ada blok tag think di raw_response?"}
        ParseThink -- "Lengkap pembuka dan penutup" --> SplitOut["Pisahkan thinking_text dan clean_response"]
        ParseThink -- "Terpotong habis max_tokens" --> TruncOut["thinking_text = isi, clean_response = Peringatan Terpotong"]
        ParseThink -- "Tidak Ada" --> NormalOut["thinking_text = None, clean_response = raw_response"]
        SplitOut --> SaveDB[/"Simpan Metrik dan Log ke SQLite via insert_log"/]
        TruncOut --> SaveDB
        NormalOut --> SaveDB
        SaveDB --> FinalOut(["Output Sukses: JSON ChatLog atau SSE event done"])
    end
```