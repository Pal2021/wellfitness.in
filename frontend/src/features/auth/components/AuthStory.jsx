import AssetImage from '../../../common/components/AssetImage';
import { ShieldCheck } from 'lucide-react';

export default function AuthStory() {
  return <aside className="auth-story" aria-label="Your WellFitness account">
    <AssetImage src="/assets/photos/gym.webp" width={800} height={1000} alt="" loading="eager" />
    <div className="auth-story__copy">
      <span className="auth-story__eyebrow">WELLFITNESS</span>
      <p>Your training.<br />Your progress.</p>
      <span>Workouts, nutrition and a plan that fits your life.</span>
    </div>
    <div className="auth-story__privacy"><ShieldCheck size={18} aria-hidden="true" /> Your account. Your records. Your choice.</div>
  </aside>;
}
