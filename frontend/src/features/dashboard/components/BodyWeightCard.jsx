import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Weight } from 'lucide-react';
import { getWeightEntries } from '../../../services/apiClient';
import { useAuth } from '../../../common/context/AuthContext';
import useMeasurements from '../../../common/hooks/useMeasurements';

export default function BodyWeightCard() {
  const { user } = useAuth();
  const measurements = useMeasurements();
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    getWeightEntries().then((response) => {
      if (active) setEntries((response.data?.data || []).filter((entry) => entry.weightKg != null)
        .sort((a, b) => a.loggedDate.localeCompare(b.loggedDate)));
    }).catch(() => { if (active) setFailed(true); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const latest = entries.at(-1);
  const currentKg = latest?.weightKg ?? (Number(user?.bodyweightKg) || null);
  const value = loading || failed || currentKg == null ? '—' : Number(measurements.weight(currentKg).toFixed(1));
  const date = latest ? new Date(`${latest.loggedDate}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : null;

  return <Link to="/weight" className="summary-card summary-card--metric summary-card--weight" aria-label="View body weight details">
    <div className="summary-card__heading"><h2>Weight</h2><span className="summary-chevron" aria-hidden="true"><ChevronRight size={17} /></span></div>
    <Weight className="summary-weight__icon" size={26} strokeWidth={1.6} aria-hidden="true" />
    <p className="summary-number numeric">{value}<small> {measurements.unit}</small></p>
    <p className="summary-card__caption">{loading ? 'Loading…' : failed ? 'Weight unavailable' : date ? `Latest · ${date}` : currentKg != null ? 'Current profile weight' : 'Record your weight'}</p>
    <p className="summary-card__caption">View trend and entries</p>
  </Link>;
}
