import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Barcode, Camera, ChevronRight, Leaf, PencilLine, Search, X } from 'lucide-react';
import { addMealEntry, getRecentMeals, searchFoodComposition } from '../../../services/apiClient';
import NutrientFields from '../components/NutrientFields';
import { nutrientsFromOff, scaleNutrients } from '../utils/nutrients';
import '../styles/nutrition.css';

const OFF_FIELDS = 'code,product_name,brands,quantity,image_front_url,image_url,serving_size,serving_quantity,nutriments';
const MEAL_TYPES = ['BREAKFAST', 'LUNCH', 'DINNER', 'SNACK'];
const MICRO_FIELDS = [
  ['sugars_100g', 'Sugar', 'g', 1], ['salt_100g', 'Salt', 'g', 1], ['vitamin-a_100g', 'Vitamin A', 'mcg', 1000000],
];

const finite = (value) => Number.isFinite(Number(value)) && value !== null && value !== '';
const round = (value, digits = 1) => Number(Number(value).toFixed(digits));
const localDate = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

function productCalories(nutrients = {}) {
  if (finite(nutrients['energy-kcal_100g'])) return Number(nutrients['energy-kcal_100g']);
  if (finite(nutrients['energy_100g'])) return Number(nutrients['energy_100g']) / 4.184;
  return null;
}

function productFromOff(product) {
  const nutrients = product.nutriments || {};
  const servingGrams = finite(product.serving_quantity)
    ? Number(product.serving_quantity)
    : Number(product.serving_size?.match(/([\d.]+)\s*g\b/i)?.[1]) || 100;
  const per100 = {
    calories: productCalories(nutrients),
    proteinGrams: finite(nutrients.proteins_100g) ? Number(nutrients.proteins_100g) : null,
    carbsGrams: finite(nutrients.carbohydrates_100g) ? Number(nutrients.carbohydrates_100g) : null,
    fatGrams: finite(nutrients.fat_100g) ? Number(nutrients.fat_100g) : null,
  };
  return {
    source: 'openfoodfacts', code: product.code, name: product.product_name || 'Unnamed product',
    brand: Array.isArray(product.brands) ? product.brands.map((brand) => brand.replace(/^[a-z]{2}:/i, '')).join(', ') : product.brands || '',
    image: product.image_front_url || product.image_url || '',
    serving: product.serving_size || `${servingGrams} g`, servingGrams, nutrients, per100,
    nutrientBase: nutrientsFromOff(nutrients, 100, product.code),
  };
}

function foodFromSaved(meal) {
  return {
    source: 'saved', code: meal.id, name: meal.foodName, brand: '', image: '',
    serving: meal.serving || '1 serving', servingGrams: 100,
    perServing: {
      calories: finite(meal.calories) ? Number(meal.calories) : null,
      proteinGrams: finite(meal.proteinGrams) ? Number(meal.proteinGrams) : null,
      carbsGrams: finite(meal.carbsGrams) ? Number(meal.carbsGrams) : null,
      fatGrams: finite(meal.fatGrams) ? Number(meal.fatGrams) : null,
    }, nutrients: {}, nutrientBase: meal.nutrients || {},
  };
}

function scaledValues(food, quantity) {
  if (food.source === 'openfoodfacts' || food.source === 'composition') {
    const grams = Number(food.servingGrams);
    const ratio = (Number.isFinite(grams) && grams > 0 ? grams : 100) * quantity / 100;
    return Object.fromEntries(Object.entries(food.per100).map(([key, value]) => [key, value == null ? null : key === 'calories' ? Math.round(value * ratio) : round(value * ratio)]));
  }
  return Object.fromEntries(Object.entries(food.perServing).map(([key, value]) => [key, value == null ? null : key === 'calories' ? Math.round(value * quantity) : round(value * quantity)]));
}

function FoodRow({ name, subtitle, image, onClick }) {
  return <button type="button" className="nutrition-add-food-row" onClick={onClick}>
    {image ? <img src={image} alt="" loading="lazy" /> : <span className="nutrition-food-placeholder"><Leaf size={18} aria-hidden="true" /></span>}
    <span><strong>{name}</strong><small>{subtitle}</small></span><ChevronRight size={17} aria-hidden="true" />
  </button>;
}

function BarcodeScanner({ barcode, onBarcodeChange, onLookup, onDetected, searching, onClose }) {
  const videoRef = useRef(null);
  const [message, setMessage] = useState('Requesting camera access…');
  const [cameraReady, setCameraReady] = useState(false);

  useEffect(() => {
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      setMessage('Camera scanning needs a supported HTTPS browser. Enter the barcode below.');
      return undefined;
    }
    let stopped = false;
    let controls;
    const video = videoRef.current;
    const start = async () => {
      try {
        const { BrowserMultiFormatReader } = await import('@zxing/browser');
        if (stopped) return;
        const reader = new BrowserMultiFormatReader(undefined, { delayBetweenScanAttempts: 250 });
        controls = await reader.decodeFromConstraints(
          { video: { facingMode: { ideal: 'environment' } }, audio: false }, video,
          (result, _error, scannerControls) => {
            if (stopped || !result) return;
            const code = result.getText();
            if (!/^\d{8,14}$/.test(code)) return;
            stopped = true;
            scannerControls.stop();
            onDetected(code);
          },
        );
        if (stopped) controls.stop();
        else { setCameraReady(true); setMessage('Hold the barcode inside the camera frame.'); }
      } catch (error) {
        if (stopped) return;
        const denied = error?.name === 'NotAllowedError' || error?.name === 'SecurityError';
        setMessage(denied ? 'Camera access was blocked. Allow access or enter the barcode below.' : 'Could not start the camera. Enter the barcode below.');
      }
    };
    start();
    return () => {
      stopped = true;
      controls?.stop();
      video?.srcObject?.getTracks().forEach((track) => track.stop());
      if (video) video.srcObject = null;
    };
  }, [onDetected]);

  return <section className="nutrition-scanner" aria-label="Barcode scanner">
    <div className="nutrition-scanner-frame"><video ref={videoRef} playsInline muted aria-label="Camera barcode view" />{!cameraReady && <Camera size={28} aria-hidden="true" />}</div>
    <p role="status" className="nutrition-caption">{message}</p>
    <form onSubmit={(event) => { event.preventDefault(); onLookup(barcode); }} className="nutrition-barcode-form"><input inputMode="numeric" value={barcode} onChange={(event) => onBarcodeChange(event.target.value)} placeholder="Enter barcode manually" aria-label="Enter barcode manually" /><button type="submit" disabled={searching || !barcode.trim()} className="nutrition-secondary">Look up</button></form>
    <button type="button" onClick={onClose} className="nutrition-text-action">Close scanner</button>
  </section>;
}

export default function AddFoodScreen() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const mealTypeParam = params.get('mealType');
  const mealType = MEAL_TYPES.includes(mealTypeParam) ? mealTypeParam : 'SNACK';
  const date = /^\d{4}-\d{2}-\d{2}$/.test(params.get('date') || '') ? params.get('date') : localDate();
  const [query, setQuery] = useState('');
  const [recentMeals, setRecentMeals] = useState([]);
  const [products, setProducts] = useState([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [food, setFood] = useState(null);
  const [quantity, setQuantity] = useState(1);
  const [quantityDraft, setQuantityDraft] = useState('1');
  const [servingText, setServingText] = useState('');
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [barcode, setBarcode] = useState('');
  const values = useMemo(() => food ? scaledValues(food, quantity) : null, [food, quantity]);
  const nutrientFactor = food?.source === 'saved' ? quantity : (Number(food?.servingGrams) > 0 ? Number(food.servingGrams) : 100) * quantity / 100;
  const trackedNutrients = scaleNutrients(food?.nutrientBase || {}, nutrientFactor);
  const validQuantity = quantityDraft !== '' && Number(quantityDraft) >= .25 && Number(quantityDraft) <= 10;
  const validServing = !food || food.source === 'saved' || Number(food.servingGrams) >= 1 && Number(food.servingGrams) <= 5000;
  const availableMacros = food ? ['proteinGrams', 'carbsGrams', 'fatGrams'].filter((key) => values[key] != null) : [];
  const macroEnergy = values ? availableMacros.reduce((total, key) => total + values[key] * (key === 'fatGrams' ? 9 : 4), 0) : 0;

  useEffect(() => {
    let active = true;
    getRecentMeals().then((response) => { if (active) setRecentMeals(response.data?.data || []); }).catch(() => { if (active) setRecentMeals([]); });
    return () => { active = false; };
  }, []);

  const returnToDiary = () => navigate(`/diet?date=${date}`);
  const enterFoodManually = (name = query) => navigate(`/diet?date=${date}`, {
    state: { manualFood: { mealType, foodName: name.trim() } },
  });

  const lookupBarcode = useCallback(async (code) => {
    const normalized = String(code || '').replace(/\D/g, '');
    if (!normalized) { setSearchError('Enter a valid barcode.'); return; }
    setSearching(true);
    setSearchError('');
    try {
      const response = await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(normalized)}.json?fields=${OFF_FIELDS}`);
      if (!response.ok) throw new Error('The food database is temporarily unavailable.');
      const data = await response.json();
      if (data.status !== 1 || !data.product) throw new Error('No product was found for this barcode. Try another barcode or enter the food manually.');
      const found = productFromOff(data.product);
      setFood(found);
      setQuantity(1);
      setQuantityDraft('1');
      setServingText(found.serving);
      setProducts([]);
      setSearchError('');
    } catch (error) {
      setSearchError(error.message || 'Could not look up this barcode.');
    } finally {
      setSearching(false);
    }
  }, []);

  const handleDetectedBarcode = useCallback((code) => {
    setBarcode(code);
    setScannerOpen(false);
    lookupBarcode(code);
  }, [lookupBarcode]);

  const searchProducts = async (event) => {
    event.preventDefault();
    const term = query.trim();
    if (!term || searching) return;
    setSearching(true);
    setSearchError('');
    setProducts([]);
    try {
      const search = new URLSearchParams({ q: term, page_size: '12', fields: OFF_FIELDS });
      const [productResult, compositionResult] = await Promise.allSettled([
        fetch(`https://search.openfoodfacts.org/search?${search.toString()}`).then(response => { if (!response.ok) throw new Error(); return response.json(); }),
        searchFoodComposition(term),
      ]);
      const data = productResult.status === 'fulfilled' ? productResult.value : {};
      const composition = compositionResult.status === 'fulfilled' ? compositionResult.value.data?.data?.foods || [] : [];
      const found = (data.hits || []).filter((item) => item.code && item.product_name).map(productFromOff);
      found.push(...composition.map(item => ({ source: 'composition', code: `fdc-${item.id}`, name: item.name, serving: '100 g', servingGrams: 100,
        brand: 'USDA FoodData Central · per 100 g', per100: item, nutrients: {}, nutrientBase: item.nutrients || {} })));
      if (!found.length && productResult.status === 'rejected') throw new Error('Food lookup unavailable');
      setProducts(found);
      if (!found.length) setSearchError('No matching products found. Try another name or enter the food manually.');
    } catch {
      setSearchError('Could not search the food database. Try again or enter the food manually.');
    } finally {
      setSearching(false);
    }
  };

  const selectSaved = (meal) => {
    const saved = foodFromSaved(meal);
    setFood(saved);
    setQuantity(1);
    setQuantityDraft('1');
    setServingText(saved.serving);
    setSaveError('');
  };

  const selectFood = (nextFood) => {
    setFood(nextFood);
    setQuantity(1);
    setQuantityDraft('1');
    setServingText(nextFood.serving || '1 serving');
    setSaveError('');
    setSearchError('');
  };

  const saveFood = async () => {
    if (!food || values.calories == null || busy || !validQuantity || !validServing) {
      setSaveError('Calories are unavailable for this food. Enter values manually in the diary to save it.');
      return;
    }
    setBusy(true);
    setSaveError('');
    try {
      await addMealEntry({
        loggedDate: date, mealType, foodName: food.name,
        serving: `${quantity} × ${servingText || 'serving'}`.slice(0, 80),
        remarks: food.source === 'openfoodfacts' ? `Open Food Facts barcode ${food.code}` : '',
        calories: values.calories,
        proteinGrams: values.proteinGrams,
        carbsGrams: values.carbsGrams,
        fatGrams: values.fatGrams,
        nutrients: trackedNutrients,
      });
      navigate(`/diet?date=${date}`, { state: { nutritionSaved: true } });
    } catch (error) {
      setSaveError(error?.response?.data?.message || error?.message || 'Could not save this food. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return <main className="nutrition-add-page">
    <header className="nutrition-add-topbar"><button type="button" aria-label="Back to food diary" onClick={returnToDiary}><ArrowLeft size={20} /></button><div><p>Nutrition</p><h1>{food ? 'Food details' : 'Add food'}</h1></div></header>

    {!food ? <div className="nutrition-add-layout">
      <section className="nutrition-add-search nutrition-surface">
        <p className="nutrition-eyebrow">{mealType === 'SNACK' ? 'SNACKS' : mealType}</p>
        <h2>What did you eat?</h2>
        <form onSubmit={searchProducts} className="nutrition-search-form">
          <Search size={19} aria-hidden="true" />
          <input value={query} onChange={(event) => setQuery(event.target.value)} maxLength={120} placeholder="Search foods and products" aria-label="Search foods and products" />
          {query && <button type="button" onClick={() => { setQuery(''); setProducts([]); setSearchError(''); }} aria-label="Clear search"><X size={17} /></button>}
          <button type="submit" disabled={!query.trim() || searching} className="nutrition-search-submit">{searching ? 'Searching' : 'Search'}</button>
        </form>
        <div className="nutrition-entry-actions"><button type="button" className="nutrition-entry-action" onClick={() => setScannerOpen(true)}><Barcode size={19} />Scan barcode</button><button type="button" className="nutrition-entry-action" onClick={() => enterFoodManually()}><PencilLine size={19} />Enter manually</button></div>
        {scannerOpen && <BarcodeScanner barcode={barcode} onBarcodeChange={setBarcode} onLookup={lookupBarcode} onDetected={handleDetectedBarcode} searching={searching} onClose={() => setScannerOpen(false)} />}
        {searchError && <p role="alert" className="nutrition-error">{searchError}</p>}
      </section>

      {products.length > 0 && <section className="nutrition-add-list nutrition-surface"><h2>Search results</h2>{products.map((item) => <FoodRow key={item.code} name={item.name} subtitle={[item.brand, item.serving].filter(Boolean).join(' · ') || 'Nutrition values may be incomplete'} image={item.image} onClick={() => selectFood(item)} />)}</section>}

      {recentMeals.length > 0 && <section className="nutrition-add-list nutrition-surface"><h2>Recently logged</h2><p className="nutrition-caption">Reuse saved nutrition values. No new estimate is made.</p>{recentMeals.slice(0, 8).map((meal) => <FoodRow key={meal.id} name={meal.foodName} subtitle={`${meal.serving || 'Serving not specified'} · ${meal.calories} kcal`} onClick={() => selectSaved(meal)} />)}</section>}

    </div> : <section className="nutrition-food-detail">
      <button type="button" className="nutrition-detail-back" onClick={() => setFood(null)}><ArrowLeft size={17} />Back to foods</button>
      <div className="nutrition-detail-hero nutrition-surface">
        {food.image ? <img src={food.image} alt="" /> : <div className="nutrition-detail-placeholder"><Leaf size={34} /></div>}
        <div><p className="nutrition-eyebrow">{food.source === 'openfoodfacts' ? 'PRODUCT NUTRITION' : food.source === 'composition' ? 'FOOD COMPOSITION' : 'SAVED FOOD'}</p><h2>{food.name}</h2>{food.brand && <p className="nutrition-caption">{food.brand}</p>}</div>
      </div>
      <section className="nutrition-detail-serving nutrition-surface"><label>Serving size<input value={servingText} maxLength={80} onChange={(event) => setServingText(event.target.value)} placeholder="Serving size" /></label><label>Quantity<input type="number" min="0.25" max="10" step="0.25" inputMode="decimal" value={quantityDraft} onChange={(event) => { const draft = event.target.value; setQuantityDraft(draft); const next = Number(draft); if (draft !== '' && Number.isFinite(next) && next >= .25 && next <= 10) setQuantity(next); }} onBlur={() => setQuantityDraft(String(quantity))} /></label></section>
      {food.source !== 'saved' && <label className="nutrition-field nutrition-surface">Grams per serving<input className="nutrition-field-control" type="number" min="1" max="5000" step="any" value={food.servingGrams} onChange={event => { const grams = event.target.value; setFood(current => ({ ...current, servingGrams: grams })); setServingText(`${grams} g`); }} /></label>}
      <section className="nutrition-detail-energy nutrition-surface"><p className="nutrition-eyebrow">ENERGY</p><p className="nutrition-detail-calories">{values.calories == null ? '—' : values.calories}<span>kcal</span></p><p className="nutrition-caption">{quantity} × {servingText || 'serving'}</p></section>
      <section className="nutrition-detail-macros nutrition-surface" aria-label="Macronutrients"><h2>Macronutrients</h2>{[
        ['proteinGrams', 'Protein', 'nutrition-tone-protein'], ['carbsGrams', 'Carbohydrates', 'nutrition-tone-carbs'], ['fatGrams', 'Fat', 'nutrition-tone-fat'],
      ].map(([key, label, tone]) => {
        const value = values[key];
        const share = value == null || macroEnergy <= 0 ? 0 : (value * (key === 'fatGrams' ? 9 : 4) / macroEnergy) * 100;
        return <div className={`nutrition-detail-macro ${tone}`} key={key}><div><strong>{label}</strong><span>{value == null ? 'Not available' : `${value} g`}</span></div><span className="nutrition-detail-track"><i style={{ width: `${share}%` }} /></span></div>;
      })}</section>
      {food.source === 'openfoodfacts' && <section className="nutrition-detail-micros nutrition-surface"><h2>Other nutrients</h2>{MICRO_FIELDS.filter(([key]) => finite(food.nutrients[key])).length ? <dl>{MICRO_FIELDS.filter(([key]) => finite(food.nutrients[key])).map(([key, label, unit, conversion]) => { const raw = Number(food.nutrients[key]) * (Number(food.servingGrams) || 100) * quantity * conversion / 100; return <div key={key}><dt>{label}</dt><dd>{round(raw, 3)} {unit}</dd></div>; })}</dl> : <p className="nutrition-caption">No additional nutrient values were provided for this product.</p>}<p className="nutrition-caption">Product information from Open Food Facts. Values may be incomplete.</p></section>}
      {saveError && <p role="alert" className="nutrition-error">{saveError}</p>}
      <NutrientFields values={trackedNutrients} disabled={busy} onChange={next => setFood(current => ({ ...current, nutrientBase: scaleNutrients(next, 1 / nutrientFactor) }))} />
      {food.source === 'composition' && <p className="nutrition-caption">USDA FoodData Central · select the matching preparation. Homemade recipes vary; review ingredients and quantities.</p>}
      {values.calories == null && <button type="button" onClick={() => enterFoodManually(food.name)} className="nutrition-secondary">Enter nutrition manually</button>}
      <button type="button" onClick={saveFood} disabled={busy || !validQuantity || !validServing} className="nutrition-detail-add app-button app-button--primary">{busy ? 'Adding…' : 'Add food'}</button>
    </section>}
  </main>;
}
