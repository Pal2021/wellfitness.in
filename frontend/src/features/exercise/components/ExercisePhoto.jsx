import AssetImage from '../../../common/components/AssetImage';
import { getExerciseImage } from '../utils/exerciseImage';

export default function ExercisePhoto({ exercise, className = '', imageClassName = '', loading = 'lazy', thumbnail = false }) {
  return <div style={{ borderRadius: 10 }} className={`relative overflow-hidden bg-panel ${className}`}>
    <AssetImage src={getExerciseImage(exercise)} alt={exercise?.name ? `${exercise.name} exercise demonstration` : 'Exercise image unavailable'} width={thumbnail ? 80 : 800} height={thumbnail ? 80 : 600} loading={loading} className={`h-full w-full ${imageClassName}`} />
  </div>;
}
