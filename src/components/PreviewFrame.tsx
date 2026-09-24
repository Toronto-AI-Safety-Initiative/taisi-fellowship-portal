// A yellow border around the whole window while an admin previews the
// portal as a fellow or facilitator, so a preview is never mistaken for the
// real thing.
export default function PreviewFrame() {
  return <div aria-hidden className="pointer-events-none fixed inset-0 z-[60] border-4 border-amber" />;
}
