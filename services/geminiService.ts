import { GoogleGenAI, LiveServerMessage, Modality, Type } from "@google/genai";
import { createBlob, PCM_SAMPLE_RATE } from "../utils/audioUtils";
import { MeetingSummary } from "../types";

export const connectToLiveSession = async (
  onOpen: () => void,
  onTranscript: (text: string) => void,
  onClose: () => void,
  onError: (error: Error) => void
): Promise<{ disconnect: () => void; audioContext: AudioContext }> => {
  
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

  // Use a standard AudioContext. 
  // We specify sampleRate, but browsers may ignore it. We must ensure robust handling.
  const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)({
    sampleRate: PCM_SAMPLE_RATE,
  });

  // Get Media Stream
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      channelCount: 1,
      sampleRate: PCM_SAMPLE_RATE,
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true, // Crucial for distance voices
    },
  });

  const source = audioContext.createMediaStreamSource(stream);
  
  // Input Gain Stage - Boosts signal before processing if microphone is quiet
  const inputGain = audioContext.createGain();
  inputGain.gain.value = 1.5; // 150% volume boost to catch quieter voices
  
  // Processing Node
  // Reduced buffer size from 4096 to 2048 for lower latency (approx 128ms)
  const scriptProcessor = audioContext.createScriptProcessor(2048, 1, 1);

  source.connect(inputGain);
  inputGain.connect(scriptProcessor);
  scriptProcessor.connect(audioContext.destination);

  const sessionPromise = ai.live.connect({
    model: 'gemini-2.5-flash-native-audio-preview-09-2025',
    callbacks: {
      onopen: () => {
        onOpen();
        
        scriptProcessor.onaudioprocess = (audioProcessingEvent) => {
          const inputData = audioProcessingEvent.inputBuffer.getChannelData(0);
          const pcmBlob = createBlob(inputData);
          
          // Send immediately to ensure real-time performance
          sessionPromise.then((session) => {
            session.sendRealtimeInput({ media: pcmBlob });
          });
        };
      },
      onmessage: (message: LiveServerMessage) => {
        // Capture transcription from the "spoken" response of the model
        const transcription = message.serverContent?.outputTranscription?.text;
        if (transcription) {
          onTranscript(transcription);
        }

        // Fallback checks
        const parts = message.serverContent?.modelTurn?.parts;
        if (parts) {
          for (const part of parts) {
            if (part.text) {
              onTranscript(part.text);
            }
          }
        }
      },
      onclose: () => {
        onClose();
      },
      onerror: (e: any) => {
        console.error("Gemini Live API Error:", e);
        onError(new Error(e.message || "An error occurred with the Gemini Live session."));
      },
    },
    config: {
      responseModalities: [Modality.AUDIO], // We must ask for Audio to use the Voice capabilities (Diarization)
      speechConfig: {
        voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Puck' } }, // Neutral voice
      },
      outputAudioTranscription: {}, // Mandatory to get the text back
      systemInstruction: `
You are an expert Court Reporter. Your duty is to transcribe speech VERBATIM.

Rules:
1.  DIARIZATION: Label speakers aggressively (e.g., "Speaker 1:", "Speaker 2:").
2.  ACCURACY: Capture every word. Do not summarize. Do not "clean up" grammar.
3.  FORMAT: Output the transcript stream directly.
4.  SPEED: Do not wait for long pauses. Output text as soon as you identify words.
5.  NO CHAT: Do not answer questions. Just repeat what you hear.
      `,
    },
  });

  return {
    disconnect: () => {
      source.disconnect();
      inputGain.disconnect();
      scriptProcessor.disconnect();
      stream.getTracks().forEach((track) => track.stop());
      audioContext.close();
      sessionPromise.then((session) => session.close());
    },
    audioContext,
  };
};

export const generateMeetingSummary = async (fullTranscript: string): Promise<MeetingSummary> => {
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

  if (!fullTranscript.trim()) {
    throw new Error("No transcript to summarize.");
  }

  let lastError: any;
  const maxRetries = 3;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: [
          {
            parts: [
              {
                text: `Analyze the following meeting transcript and generate a structured meeting summary.
If a section (like Action Items) has no relevant content, return an empty array for that field.

TRANSCRIPT:
${fullTranscript}`
              }
            ]
          }
        ],
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              keyPoints: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "Key discussion points.",
              },
              actionItems: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "Action items.",
              },
              decisions: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "Decisions or conclusions.",
              },
              speakers: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "List of speakers and notable contributions.",
              },
            },
            required: ["keyPoints", "actionItems", "decisions", "speakers"],
          },
        },
      });

      const text = response.text;
      if (!text) throw new Error("Failed to generate summary text");
      
      return JSON.parse(text) as MeetingSummary;
      
    } catch (e: any) {
      console.warn(`Summary generation attempt ${attempt} failed:`, e);
      lastError = e;
      if (attempt < maxRetries) {
        await new Promise(resolve => setTimeout(resolve, attempt * 1000));
      }
    }
  }

  throw lastError || new Error("Failed to generate summary after multiple attempts.");
};