
export const fileToBase64 = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = (error) => reject(error);
  });
};

export const cropImage = (imageSrc: string, targetAspectRatio: number): Promise<string> => {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.onload = () => {
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');
            if (!ctx) {
                return reject(new Error('Could not get canvas context'));
            }

            const imgAspectRatio = img.width / img.height;
            let sx = 0, sy = 0, sWidth = img.width, sHeight = img.height;

            if (imgAspectRatio > targetAspectRatio) {
                // Image is wider than target, crop width
                sWidth = img.height * targetAspectRatio;
                sx = (img.width - sWidth) / 2;
            } else if (imgAspectRatio < targetAspectRatio) {
                // Image is taller than target, crop height
                sHeight = img.width / targetAspectRatio;
                sy = (img.height - sHeight) / 2;
            }

            canvas.width = sWidth;
            canvas.height = sHeight;

            ctx.drawImage(img, sx, sy, sWidth, sHeight, 0, 0, sWidth, sHeight);

            // Get the original image type, default to jpeg
            const mimeType = imageSrc.match(/data:(image\/\w+);/)?.[1] || 'image/jpeg';
            resolve(canvas.toDataURL(mimeType));
        };
        img.onerror = (error) => reject(error);
        img.src = imageSrc;
    });
};
