const ASSET_IDLE_TIMEOUT_MS = 20_000;

export const OPENING_ASSETS = {
  logo: '/assets/kgec-logo.png',
  meadow: '/assets/meadow-bg.jpg',
  videos: ['/videos/dithered-video-1.mp4', '/videos/dithered-video-2.mp4'],
};

export function loadOpeningAssets(
  onProgress: (progress: number) => void,
  onReady: (assets: typeof OPENING_ASSETS) => void,
) {
  const controller = new AbortController();
  const { signal } = controller;
  const objectUrls: string[] = [];
  const assets = { ...OPENING_ASSETS, videos: [...OPENING_ASSETS.videos] };
  let settled = 0;
  const total = 3 + assets.videos.length;
  let timeout: number;

  const resetIdleTimeout = () => {
    window.clearTimeout(timeout);
    timeout = window.setTimeout(() => {
      controller.abort();
      onReady(assets);
    }, ASSET_IDLE_TIMEOUT_MS);
  };

  const download = async (src: string, decodeImage = false) => {
    const response = await fetch(src, { signal });
    if (!response.ok) throw new Error(`Could not load ${src}: ${response.status}`);

    signal.throwIfAborted();
    const body = response.body?.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, stream) {
        if (!signal.aborted) resetIdleTimeout();
        stream.enqueue(chunk);
      },
    }));
    const blob = await new Response(body, { headers: response.headers }).blob();
    signal.throwIfAborted();
    const url = URL.createObjectURL(blob);
    objectUrls.push(url);

    if (decodeImage) {
      const image = new Image();
      image.src = url;
      await image.decode();
      signal.throwIfAborted();
    }

    return url;
  };

  const track = async (task: Promise<unknown>) => {
    try {
      await task;
    } catch {
      // The stage retains the original URL when a preload fails.
    }
    if (!signal.aborted) onProgress(++settled / total);
  };

  resetIdleTimeout();

  void Promise.all([
    track(download(assets.logo, true).then((url) => { assets.logo = url; })),
    track(download(assets.meadow, true).then((url) => { assets.meadow = url; })),
    track(document.fonts.ready),
    ...assets.videos.map((src, index) =>
      track(download(src).then((url) => { assets.videos[index] = url; })),
    ),
  ]).then(() => {
    if (signal.aborted) return;
    window.clearTimeout(timeout);
    onReady(assets);
  });

  return () => {
    window.clearTimeout(timeout);
    controller.abort();
    objectUrls.forEach((url) => URL.revokeObjectURL(url));
  };
}
