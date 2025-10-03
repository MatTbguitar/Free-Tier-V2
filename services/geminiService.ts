import { GoogleGenAI } from '@google/genai';
import { type JobSettings, Orientation, MotionDirection } from '../types';
import { VEO_MODEL_NAME, POLL_INTERVAL_MS, VIDEO_DURATION_S, VIDEO_FPS, LOADING_MESSAGES } from '../constants';

function generatePrompt(settings: JobSettings, motionDirection: MotionDirection): string {
  const motion = `a single, ultra-smooth, soft, continuous, constant-speed cinematic dolly ${motionDirection}`;
  const stability = settings.stabilization ? "The stability of the shot must be maximum, with no jitter or shake." : "The motion must be steady and fluid, with no jitter or shake.";
  const slowMo = settings.slowMotion ? "The motion should be in slow motion." : "";
  const resolution = settings.orientation === Orientation.HORIZONTAL ? '1920×1080' : '1080×1920';

  return `Animate the provided photograph into a cinematic video exactly ${VIDEO_DURATION_S} seconds long.

**Primary Goal:** Create one single, continuous camera move. The camera motion must be ${motion}.

**Strict Motion Rules:**
- The motion must begin instantly at frame 0. Do not use any still frames, pauses, or fade-ins at the start.
- The motion must flow smoothly and softly at a constant speed. Do not use any acceleration, deceleration, sudden stops, or speed ramps.
- The motion must continue without cuts, dissolves, or transitions.
- The motion must end naturally at the ${VIDEO_DURATION_S}-second mark. Do not use a snap freeze at the end.
- ${stability}

**Strict Content Rules:**
- The uploaded photo must remain exactly the same. Do not edit, add, or remove any objects. Do not hallucinate or generate new details. Only animate the original image.
- If ceiling fans are visible in the photo, animate them to spin slowly and smoothly, matching the natural motion of a real ceiling fan. Fans must never appear if they are not in the original photo.
- Strictly forbid adding any text, numbers, words, logos, watermarks, or symbols. This is especially important for aerial/drone shots, which must have no overlays or annotations.
- Strictly forbid adding any humans, figures, cameras, tripods, drones, or any other equipment.
- The creativity level must be zero.

**Technical Output Specifications:**
- Format: A valid MP4 file (H.264, AAC or silent).
- Duration: Exactly ${VIDEO_DURATION_S} seconds (with correct metadata > 0).
- Frame Rate: ${VIDEO_FPS} fps.
- Resolution: ${resolution}.
${slowMo}`;
}


export const animateImage = async (
    ai: GoogleGenAI,
    base64Image: string,
    settings: JobSettings,
    onProgress: (message: string) => void,
): Promise<string> => {
    
    const mimeType = base64Image.substring(base64Image.indexOf(":") + 1, base64Image.indexOf(";"));
    const imageData = base64Image.split(',')[1];
    
    // Automatically and randomly decide the motion direction
    const motionDirection = Math.random() < 0.5 ? MotionDirection.IN : MotionDirection.OUT;
    const prompt = generatePrompt(settings, motionDirection);

    let operation = await ai.models.generateVideos({
        model: VEO_MODEL_NAME,
        prompt: prompt,
        image: {
            imageBytes: imageData,
            mimeType: mimeType
        },
        config: {
            numberOfVideos: 1
        }
    });

    let messageIndex = 0;
    const intervalId = setInterval(() => {
      onProgress(LOADING_MESSAGES[messageIndex]);
      messageIndex = (messageIndex + 1) % LOADING_MESSAGES.length;
    }, 5000);

    while (!operation.done) {
        await new Promise(resolve => setTimeout(resolve, POLL_INTERVAL_MS));
        try {
            operation = await ai.operations.getVideosOperation({ operation: operation });
        } catch (e) {
            // Handle cases where the operation might expire or be ungettable
            console.error("Error polling for video operation status:", e);
            clearInterval(intervalId);
            throw new Error("Failed to get video generation status. The operation may have timed out.");
        }
    }
    
    clearInterval(intervalId);

    if (operation.error) {
        console.error("Video generation failed:", operation.error);
        throw new Error((operation.error as any).message || "Video generation failed with an unknown error.");
    }
    
    const downloadLink = operation.response?.generatedVideos?.[0]?.video?.uri;

    if (!downloadLink) {
        throw new Error("Video generation succeeded, but no download link was provided.");
    }
    
    onProgress("Downloading video...");

    try {
        const response = await fetch(`${downloadLink}&key=${process.env.API_KEY}`);
        if (!response.ok) {
            throw new Error(`Failed to download video: ${response.statusText}`);
        }
        const blob = await response.blob();
        return URL.createObjectURL(blob);
    } catch (e) {
        console.error("Error fetching video from download link:", e);
        throw new Error("Could not download the generated video file.");
    }
};