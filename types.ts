export interface TranscriptSegment {
  id: string;
  timestamp: string;
  speaker: string;
  text: string;
  isFinal: boolean;
  isInaudible?: boolean;
}

export interface MeetingSummary {
  keyPoints: string[];
  actionItems: string[];
  decisions: string[];
  speakers: string[];
}

export enum AppStatus {
  IDLE = 'IDLE',
  CONNECTING = 'CONNECTING',
  RECORDING = 'RECORDING',
  PROCESSING_SUMMARY = 'PROCESSING_SUMMARY',
  COMPLETED = 'COMPLETED',
  ERROR = 'ERROR'
}

export interface AudioVisualizerProps {
  stream: MediaStream | null;
  isActive: boolean;
}