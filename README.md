# ScribeAI

ScribeAI is a real-time, high-accuracy meeting transcription assistant powered by the Gemini 2.5 Live API, surfacing structured intelligence—summaries, action items, decisions—seconds after words are spoken.

## Demo

Experience the workflow end-to-end: [ScribeAI Demo](https://youtu.be/RuUEXCF_5jA).

## Architecture Comparison

| Workflow | Latency Profile | Reliability Characteristics |
| :--- | :--- | :--- |
| **Streaming (Gemini Live)** | **Ultra-low** (<500 ms). Audio arrives as real-time chunks, enabling immediate transcription and feedback during the conversation. | **Moderate**. Requires a long-lived WebSocket session. Network jitter or packet loss can drop the stream, so the client implements retry and backoff strategies. |
| **Upload (REST API)** | **High** (Recording + Upload + Processing). Insights are only available after the capture completes, which disqualifies it for live coaching scenarios. | **High**. Stateless HTTP with automatic retries makes it resilient even on noisy networks; ideal for archival but not interactivity. |

## Key Design Decisions

- **Streaming-first intelligence**: Gemini Live provides a “second participant” experience where transcripts, speaker diarization, and insights are generated in place as the meeting evolves.
- **Aggressive audio normalization**: Input is forced to 16 kHz mono and buffered to maintain sync with Gemini’s expectations, minimizing transcription drift.
- **Client-side resilience**: WebSocket reconnects, exponential backoff, and optimistic UI states reduce perceived downtime when the stream hiccups.
- **Upload as a fallback**: While not the default, the REST workflow remains available for post-call archival when reliability outweighs latency.