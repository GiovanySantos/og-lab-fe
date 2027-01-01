import { useEffect, useRef } from 'react';

interface VideoPreviewProps {
  /** The converted MP4, read from the device. */
  readonly file: Blob;
  readonly label: string;
}

/**
 * The converted video, in the lesson player's look (Aula.dc.html): 16:9, no frame, 22 px corners,
 * a near-black fill behind it, the browser's own controls without «Baixar». Played from an object
 * URL of the device's file, revoked when it goes.
 */
export function VideoPreview({ file, label }: VideoPreviewProps) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (video === null) {
      return undefined;
    }
    const url = URL.createObjectURL(file);
    video.src = url;
    return () => {
      video.removeAttribute('src');
      URL.revokeObjectURL(url);
    };
  }, [file]);

  return (
    <div className="relative aspect-video max-h-[42dvh] w-full flex-none overflow-hidden rounded-[1.375rem] bg-plant-black">
      <video
        ref={videoRef}
        controls
        controlsList="nodownload"
        preload="metadata"
        aria-label={label}
        className="size-full object-contain"
      />
    </div>
  );
}
