import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Dumbbell, Plus, Search, X } from 'lucide-react';
import Skeleton from '../../../common/components/Skeleton';
import ExerciseCard from '../components/ExerciseCard';
import ExerciseCategories from '../components/ExerciseCategories';
import AddCustomExerciseModal from '../components/AddCustomExerciseModal';
import { readable } from '../utils/exerciseCategories';
import * as exerciseService from '../services/exerciseService';
import '../../workout/styles/training.css';

export default function ExercisesScreen() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [exercises, setExercises] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedMuscleGroup, setSelectedMuscleGroup] = useState(params.get('muscleGroup') || '');
  const [activeTab, setActiveTab] = useState('library');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  useEffect(() => {
    let cancelled = false;
    exerciseService.fetchAllExercises().then((data) => { if (!cancelled) setExercises(data); })
      .catch((requestError) => { if (!cancelled) setError(requestError.message || 'Failed to load exercises'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [reloadKey]);
  const libraryExercises = useMemo(() => exercises.filter((exercise) => !exercise.userId), [exercises]);
  const muscleGroups = useMemo(() => exerciseService.getMuscleGroups(libraryExercises), [libraryExercises]);
  const filteredExercises = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return exercises.filter((exercise) => {
      if (activeTab === 'library' && exercise.userId) return false;
      if (activeTab === 'custom' && !exercise.userId) return false;
      if (activeTab === 'library' && selectedMuscleGroup && exercise.muscleGroup !== selectedMuscleGroup) return false;
      return !query || exercise.name?.toLowerCase().includes(query);
    });
  }, [exercises, activeTab, searchTerm, selectedMuscleGroup]);
  const refresh = () => { setError(''); setLoading(true); setReloadKey((value) => value + 1); };
  const handleCreateCustomExercise = async (data) => { await exerciseService.createCustomExercise(data); refresh(); };
  return <main className="training-page exercise-library">
    <header className="exercise-library__header"><p className="training-caption">Browse movements or add your own.</p><button type="button" className="training-icon-button" onClick={() => setIsAddModalOpen(true)} aria-label="Create a custom exercise"><Plus size={22} /></button></header>
    <div className="training-search"><Search size={19} aria-hidden="true" /><input aria-label="Search exercises" type="search" placeholder="Search exercises" value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} />{searchTerm && <button type="button" onClick={() => setSearchTerm('')} aria-label="Clear search"><X size={18} /></button>}</div>
    <div className="training-segment" aria-label="Exercise collection"><button type="button" onClick={() => setActiveTab('library')} aria-pressed={activeTab === 'library'}>Library</button><button type="button" onClick={() => setActiveTab('custom')} aria-pressed={activeTab === 'custom'}>My Exercises</button></div>
    {activeTab === 'library' && muscleGroups.length > 0 && <div className="training-filters" aria-label="Filter by muscle group">{['', ...muscleGroups].map((group) => <button type="button" key={group || 'all'} aria-pressed={selectedMuscleGroup === group} onClick={() => setSelectedMuscleGroup(group)}>{group ? readable(group) : 'All'}</button>)}</div>}
    {!loading && !error && activeTab === 'library' && !searchTerm && !selectedMuscleGroup && <section className="training-section"><div className="training-section__heading"><h2>Browse by Muscle</h2></div><ExerciseCategories exercises={libraryExercises} onSelect={setSelectedMuscleGroup} /></section>}
    <section className="training-section" aria-labelledby="exercise-results-title"><div className="training-section__heading"><h2 id="exercise-results-title">{searchTerm ? 'Search Results' : activeTab === 'custom' ? 'My Exercises' : selectedMuscleGroup ? readable(selectedMuscleGroup) : 'All Exercises'}</h2>{!loading && !error && <span className="training-caption" role="status">{filteredExercises.length} {filteredExercises.length === 1 ? 'exercise' : 'exercises'}</span>}</div>
      {loading && <Skeleton label="Loading exercise library" />}
      {!loading && error && <div className="training-empty" role="alert"><p>{error}</p><button type="button" onClick={refresh} className="app-button app-button--secondary">Try again</button></div>}
      {!loading && !error && filteredExercises.length === 0 && <div className="training-empty"><Dumbbell size={30} aria-hidden="true" /><h3>{activeTab === 'custom' && !searchTerm ? 'Make it yours' : 'No exercises found'}</h3><p>{activeTab === 'custom' && !searchTerm ? 'Add a movement to your personal library.' : 'Try another search or muscle group.'}</p>{(searchTerm || selectedMuscleGroup) && <button type="button" onClick={() => { setSearchTerm(''); setSelectedMuscleGroup(''); }} className="app-button app-button--secondary">Clear filters</button>}{activeTab === 'custom' && !searchTerm && <button type="button" onClick={() => setIsAddModalOpen(true)} className="app-button app-button--secondary">Create exercise</button>}</div>}
      {!loading && !error && filteredExercises.length > 0 && <div className="exercise-results">{filteredExercises.map((exercise) => <ExerciseCard key={exercise.id} exercise={exercise} onSelect={(item) => navigate(`/exercises/${item.id}`, { state: { exercise: item } })} />)}</div>}
    </section>
    {isAddModalOpen && <AddCustomExerciseModal isOpen={isAddModalOpen} onClose={() => setIsAddModalOpen(false)} onExerciseCreated={handleCreateCustomExercise} />}
  </main>;
}
