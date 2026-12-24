import { useTranslation } from '../../i18n';
import { Input, Textarea } from '../../design-system';
import type { World } from '../../services/worldApi';

interface WorldBasicInfoFormProps {
  name: string;
  onNameChange: (value: string) => void;
  genre: World['genre'];
  onGenreChange: (value: World['genre']) => void;
  mapScale: World['mapScale'];
  onMapScaleChange: (value: World['mapScale']) => void;
  totalArea?: number;
  onTotalAreaChange: (value: number | undefined) => void;
  areaUnit?: string;
  onAreaUnitChange: (value: string | undefined) => void;
  description: string;
  onDescriptionChange: (value: string) => void;
}

const GENRES: ReadonlyArray<{ value: World['genre']; labelKey: 'genreFantasy' | 'genreSciFi' | 'genreWuxia' | 'genreModern' | 'genreCustom' }> = [
  { value: 'fantasy', labelKey: 'genreFantasy' },
  { value: 'sci-fi', labelKey: 'genreSciFi' },
  { value: 'wuxia', labelKey: 'genreWuxia' },
  { value: 'modern', labelKey: 'genreModern' },
  { value: 'custom', labelKey: 'genreCustom' },
];

const MAP_SCALES: ReadonlyArray<{ value: NonNullable<World['mapScale']>; tiers: string }> = [
  { value: 'multiverse', tiers: 'Đa thế giới → Thế giới → Hành tinh → Khu vực → Địa điểm' },
  { value: 'world', tiers: 'Thế giới → Hành tinh → Khu vực → Địa điểm' },
  { value: 'planet', tiers: 'Hành tinh → Khu vực → Địa điểm' },
  { value: 'super-continent', tiers: 'Siêu lục địa → Khu vực → Địa điểm' },
];

export function WorldBasicInfoForm({
  name,
  onNameChange,
  genre,
  onGenreChange,
  mapScale,
  onMapScaleChange,
  totalArea,
  onTotalAreaChange,
  areaUnit,
  onAreaUnitChange,
  description,
  onDescriptionChange,
}: WorldBasicInfoFormProps) {
  const t = useTranslation();
  const UNIT_PRESETS = ['km²', 'mi²', 'năm ánh sáng', 'AU'];
  // Top-tier area is unbounded / per-node for the larger scales, so a single
  // "total world area" (and its unit) is meaningless there — only show for
  // planet / super-continent.
  const showTotalArea = mapScale !== 'multiverse' && mapScale !== 'world';

  return (
    <div className="bg-surface border border-line rounded-[var(--radius-card,var(--radius-lg))] p-6 space-y-5">
      <h2 className="text-xl font-display font-medium text-ink border-b border-line pb-3">
        {t.worldCreate.generalInfo}
      </h2>

      <Input
        label={t.worldCreate.worldName}
        placeholder={t.worldCreate.worldNamePlaceholder}
        required
        value={name}
        onChange={(e) => onNameChange(e.target.value)}
      />

      <div className="flex flex-col gap-1.5">
        <label htmlFor="world-genre" className="text-sm font-medium text-ink">
          {t.worldCreate.genre}
        </label>
        <select
          id="world-genre"
          className="w-full min-h-[44px] px-3 py-2 text-base rounded-[var(--radius,var(--radius-md))] bg-bg border border-line text-ink transition-colors duration-fast ease-standard focus:outline-none focus:border-accent focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
          value={genre}
          onChange={(e) => onGenreChange(e.target.value as World['genre'])}
        >
          {GENRES.map((g) => (
            <option key={g.value} value={g.value}>
              {t.worldCreate[g.labelKey]}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="world-map-scale" className="text-sm font-medium text-ink">
          {t.worldCreate.mapScale}
        </label>
        <select
          id="world-map-scale"
          className="w-full min-h-[44px] px-3 py-2 text-base rounded-[var(--radius,var(--radius-md))] bg-bg border border-line text-ink transition-colors duration-fast ease-standard focus:outline-none focus:border-accent focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
          value={mapScale}
          onChange={(e) => onMapScaleChange(e.target.value as World['mapScale'])}
          required
        >
          {MAP_SCALES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.value} · {s.tiers}
            </option>
          ))}
        </select>
        <p className="text-xs text-ink-2">{t.worldCreate.mapScaleHint}</p>
      </div>

      {showTotalArea && (
        <>
          <Input
            label={t.worldCreate.totalArea}
            placeholder={t.worldCreate.totalAreaPlaceholder}
            type="number"
            min={0}
            value={totalArea ?? ''}
            onChange={(e) => {
              const raw = e.target.value;
              onTotalAreaChange(raw.trim() === '' ? undefined : Number(raw));
            }}
          />
          <p className="text-xs text-ink-2 -mt-2">{t.worldCreate.totalAreaHint}</p>
        </>
      )}

      {showTotalArea && (
        <div className="flex flex-col gap-1.5">
          <label htmlFor="world-area-unit" className="text-sm font-medium text-ink">
            {t.worldCreate.areaUnit}
          </label>
          <div className="flex gap-2">
            <input
              id="world-area-unit"
              className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-bg border border-line text-ink transition-colors duration-fast ease-standard focus:outline-none focus:border-accent focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
              placeholder={t.worldCreate.areaUnitPlaceholder}
              value={areaUnit ?? ''}
              onChange={(e) => onAreaUnitChange(e.target.value)}
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {UNIT_PRESETS.map((u) => (
              <button
                key={u}
                type="button"
                onClick={() => onAreaUnitChange(u)}
                className={`min-h-[36px] px-3 py-1 rounded-[var(--radius,var(--radius-sm))] text-xs font-medium border transition-colors duration-fast ${
                  areaUnit === u
                    ? 'bg-accent-soft border-accent text-accent'
                    : 'bg-surface-2 border-line text-ink-2 hover:text-ink'
                }`}
              >
                {u}
              </button>
            ))}
          </div>
        </div>
      )}

      <Textarea
        label={t.worldCreate.description}
        placeholder={t.worldCreate.descriptionPlaceholder}
        rows={4}
        value={description}
        onChange={(e) => onDescriptionChange(e.target.value)}
      />
    </div>
  );
}