# ScribeAI

ScribeAI is a real-time, high-accuracy meeting transcription and diarization tool powered by the Gemini 2.5 Live API. It features a futuristic "Sonic Void" aesthetic and provides immediate intelligence outputs including summaries, action items, and decision tracking.

## Architecture Comparison

| Workflow | Latency | Reliability |
| :--- | :--- | :--- |
| **Streaming (Gemini Live)** | **Ultra-Low (<500ms)**. Audio is processed in real-time chunks, providing immediate transcription and feedback. | **Moderate**. Relies on a persistent WebSocket connection. Network interruptions can cause session drops, requiring robust client-side reconnection logic. |
| **Upload (Rest API)** | **High**. Latency includes Recording Duration + Upload Time + Processing Time. Feedback is only available after the session ends. | **High**. Uses standard HTTP requests with built-in retry mechanisms. Far less sensitive to momentary network jitter or packet loss during recording. |

## Design Decisions

ScribeAI exclusively utilizes the **Streaming** workflow to deliver a "live participant" experience. By utilizing the Gemini Live API over WebSockets, the application provides instant transcription and diarization, allowing users to interact with the intelligence layer (transcripts and speaker ID) as the conversation unfolds.

While the Upload workflow offers higher theoretical reliability for archival purposes in unstable network environments, the latency penalty renders it unsuitable for a real-time assistant. To mitigate the reliability risks associated with streaming, the application implements aggressive sample rate matching (16kHz) and client-side error handling to maintain session stability.