
export enum Orientation {
  HORIZONTAL = '16:9',
  VERTICAL = '9:16',
}

export enum MotionDirection {
  IN = 'in',
  OUT = 'out',
}

export enum ProcessingStatus {
  IDLE,
  PROCESSING,
  DONE,
  ERROR,
}

export interface JobSettings {
  orientation: Orientation;
  slowMotion: boolean;
  stabilization: boolean;
}

export interface PendingJob {
  id: string;
  file: File;
  previewUrl: string;
  status: ProcessingStatus;
  progressMessage?: string;
}

export interface CompletedJob {
  id: string;
  thumbnailUrl: string;
  videoUrl: string;
  fileName: string;
}
