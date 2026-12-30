"use client";

import { useState } from "react";

interface AnnouncementsIframeProps {
  src: string;
  title: string;
  loadingText: string;
}

export default function AnnouncementsIframe({
  src,
  title,
  loadingText,
}: AnnouncementsIframeProps) {
  const [loaded, setLoaded] = useState(false);

  return (
    <div className="relative">
      {!loaded && (
        <div
          role="status"
          className="absolute inset-0 flex items-center justify-center bg-white text-gray-600"
        >
          {loadingText}
        </div>
      )}
      <iframe
        src={src}
        title={title}
        className="w-full min-h-[640px] border-0"
        loading="lazy"
        onLoad={() => setLoaded(true)}
      />
    </div>
  );
}
