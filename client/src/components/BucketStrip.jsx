/**
 * 100 cells, one per bucket. Buckets below the rollout percentage are filled.
 * A user's bucket (when known) is marked, so you can see why they are in or out.
 */
export default function BucketStrip({ percentage = 0, bucket = null, compact = false }) {
  return (
    <div className={`strip ${compact ? 'compact' : ''}`} role="img"
      aria-label={`Rollout ${percentage} percent${bucket !== null ? `, user bucket ${bucket}` : ''}`}>
      {Array.from({ length: 100 }, (_, i) => (
        <span key={i} className={`cell ${i < percentage ? 'on' : ''} ${i === bucket ? 'me' : ''}`} />
      ))}
    </div>
  );
}
