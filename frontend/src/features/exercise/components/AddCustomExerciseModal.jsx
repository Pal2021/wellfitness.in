import { createPortal } from 'react-dom';
import { useRef, useState } from "react";
import useDialogFocus from '../../../common/hooks/useDialogFocus';
import { X, Plus } from "lucide-react";

export default function AddCustomExerciseModal({ isOpen, onClose, onExerciseCreated }) {
  const [formData, setFormData] = useState({
    name: "",
    muscleGroup: "CHEST",
    equipment: "DUMBBELL",
    difficulty: "BEGINNER",
    isCompound: false,
    instructions: "",
    imageUrl: "",
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const dialogRef = useRef(null);
  useDialogFocus(dialogRef, onClose, loading);
  if (!isOpen) return null;

  const muscleGroups = ["CHEST", "BACK", "LEGS", "SHOULDERS", "BICEPS", "TRICEPS", "CORE"];
  const equipmentTypes = ["DUMBBELL", "BARBELL", "MACHINE", "CABLE", "BODYWEIGHT", "OTHER"];
  const difficulties = ["BEGINNER", "INTERMEDIATE", "ADVANCED"];

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;
    if (!formData.name.trim()) {
      setError("Exercise name is required");
      return;
    }

    if (formData.imageUrl) {
      try {
        const photoUrl = new URL(formData.imageUrl);
        if (!['http:', 'https:'].includes(photoUrl.protocol)) throw new Error('Invalid photo URL');
      } catch {
        setError('Enter a valid http or https photo URL');
        return;
      }
    }

    try {
      setLoading(true);
      setError("");
      await onExerciseCreated(formData);
      onClose();
      setFormData({
        name: "",
        muscleGroup: "CHEST",
        equipment: "DUMBBELL",
        difficulty: "BEGINNER",
        isCompound: false,
        instructions: "",
        imageUrl: "",
      });
    } catch (err) {
      setError(err.message || "Failed to create exercise");
    } finally {
      setLoading(false);
    }
  };

  return createPortal(<div className="training-modal-backdrop custom-exercise-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !loading) onClose(); }}>
    <section ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="custom-exercise-title" tabIndex={-1} className="training-modal custom-exercise-modal">
      <header className="custom-exercise-modal__header"><div><h2 id="custom-exercise-title">New Exercise</h2><p>Add a movement to your library.</p></div><button type="button" className="training-icon-button" onClick={onClose} disabled={loading} aria-label="Close custom exercise"><X size={21} /></button></header>
      <form id="custom-exercise-form" onSubmit={handleSubmit} className="custom-exercise-form">
        {error && <p role="alert" className="training-error">{error}</p>}
        <label htmlFor="custom-exercise-name">Exercise name<input id="custom-exercise-name" required value={formData.name} onChange={(event) => setFormData({ ...formData, name: event.target.value })} placeholder="Name your exercise" className="app-input" /></label>
        <div className="custom-exercise-form__pair"><label htmlFor="custom-exercise-muscle">Muscle group<select id="custom-exercise-muscle" className="app-select" value={formData.muscleGroup} onChange={(event) => setFormData({ ...formData, muscleGroup: event.target.value })}>{muscleGroups.map((group) => <option key={group} value={group}>{group.charAt(0) + group.slice(1).toLowerCase()}</option>)}</select></label>
        <label htmlFor="custom-exercise-equipment">Equipment<select id="custom-exercise-equipment" className="app-select" value={formData.equipment} onChange={(event) => setFormData({ ...formData, equipment: event.target.value })}>{equipmentTypes.map((equipment) => <option key={equipment} value={equipment}>{equipment.charAt(0) + equipment.slice(1).toLowerCase()}</option>)}</select></label></div>
        <label htmlFor="custom-exercise-difficulty">Experience level<select id="custom-exercise-difficulty" className="app-select" value={formData.difficulty} onChange={(event) => setFormData({ ...formData, difficulty: event.target.value })}>{difficulties.map((difficulty) => <option key={difficulty} value={difficulty}>{difficulty.charAt(0) + difficulty.slice(1).toLowerCase()}</option>)}</select></label>
        <label className="custom-exercise-form__checkbox"><input type="checkbox" checked={formData.isCompound} onChange={(event) => setFormData({ ...formData, isCompound: event.target.checked })} /><span>Compound movement<small>Uses multiple muscle groups</small></span></label>
        <label htmlFor="custom-exercise-image">Photo URL <small>Optional</small><input id="custom-exercise-image" type="url" maxLength={500} placeholder="https://example.com/exercise.jpg" value={formData.imageUrl} onChange={(event) => setFormData({ ...formData, imageUrl: event.target.value })} className="app-input" /></label>
        <label htmlFor="custom-exercise-instructions">Instructions <small>Optional</small><textarea id="custom-exercise-instructions" value={formData.instructions} onChange={(event) => setFormData({ ...formData, instructions: event.target.value })} placeholder="How to perform this exercise" className="app-input" rows={4} /></label>
      </form>
      <footer className="custom-exercise-modal__footer"><button type="button" className="app-button app-button--secondary" disabled={loading} onClick={onClose}>Cancel</button><button type="submit" form="custom-exercise-form" disabled={loading} aria-busy={loading || undefined} className="app-button app-button--primary">{loading ? 'Saving…' : <><Plus size={18} aria-hidden="true" />Save exercise</>}</button></footer>
    </section>
  </div>, document.body);
}