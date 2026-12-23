import { ArrowRight, Dumbbell, Play, Pencil } from 'lucide-react';
import { Link } from 'react-router-dom';
import AssetImage from '../../../common/components/AssetImage';

export default function TrainingHero({ title, planName, detail, status, action, emptyAction }) {
  const Icon = action.kind === 'edit' ? Pencil : action.kind === 'start' ? Play : ArrowRight;
  const actionContent = <><Icon size={22} fill={action.kind === 'start' ? 'currentColor' : 'none'} aria-hidden="true" /><span className="sr-only">{action.label}</span></>;
  return <article className="training-hero">
    <AssetImage src="/assets/photos/gym.webp" alt="" loading="eager" className="training-hero__image" />
    <div className="training-hero__content"><div className="training-hero__top"><span>{status || 'Your training'}</span><Dumbbell size={23} aria-hidden="true" /></div>
      <div className="training-hero__bottom"><div><p>{planName}</p><h2>{title}</h2><p className="training-hero__detail">{detail}</p></div>
        {action.onClick ? <button type="button" className="training-hero__action" onClick={action.onClick} aria-label={action.label}>{actionContent}</button> : <Link className="training-hero__action" to={action.path} aria-label={action.label}>{actionContent}</Link>}
      </div>
      {emptyAction && <Link className="training-hero__empty-link" to={emptyAction.path}>{emptyAction.label}</Link>}
    </div>
  </article>;
}
