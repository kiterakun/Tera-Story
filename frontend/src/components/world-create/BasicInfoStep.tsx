import type { Dispatch, SetStateAction } from 'react';
import type { World } from '../../services/worldApi';
import { useTranslation } from '../../i18n';
import { AiWorldGenerator } from './AiWorldGenerator';
import { WorldBasicInfoForm } from './WorldBasicInfoForm';

interface BasicInfoStepProps {
  name: string;
  setName: Dispatch<SetStateAction<string>>;
  description: string;
  setDescription: Dispatch<SetStateAction<string>>;
  genre: World['genre'];
  setGenre: Dispatch<SetStateAction<World['genre']>>;
  mapScale?: World['mapScale'];
  setMapScale: Dispatch<SetStateAction<World['mapScale'] | undefined>>;
  totalArea?: number;
  setTotalArea: Dispatch<SetStateAction<number | undefined>>;
  areaUnit?: string;
  setAreaUnit: Dispatch<SetStateAction<string | undefined>>;
  aiPrompt: string;
  setAiPrompt: Dispatch<SetStateAction<string>>;
  onAiGenerate: () => void;
  isGenerating: boolean;
  errorMessage?: string | null;
  onClearError?: () => void;
}

export function BasicInfoStep({
  name,
  setName,
  description,
  setDescription,
  genre,
  setGenre,
  mapScale,
  setMapScale,
  totalArea,
  setTotalArea,
  areaUnit,
  setAreaUnit,
  aiPrompt,
  setAiPrompt,
  onAiGenerate,
  isGenerating,
  errorMessage,
  onClearError,
}: BasicInfoStepProps) {
  const t = useTranslation();
  return (
    <section aria-label={t.worldCreate.basicInfoStep} className="space-y-6">
      <AiWorldGenerator
        prompt={aiPrompt}
        onChange={setAiPrompt}
        onGenerate={onAiGenerate}
        isGenerating={isGenerating}
        errorMessage={errorMessage}
        onClearError={onClearError}
      />
      <WorldBasicInfoForm
        name={name}
        onNameChange={setName}
        genre={genre}
        onGenreChange={setGenre}
        mapScale={mapScale}
        onMapScaleChange={setMapScale}
        totalArea={totalArea}
        onTotalAreaChange={setTotalArea}
        areaUnit={areaUnit}
        onAreaUnitChange={setAreaUnit}
        description={description}
        onDescriptionChange={setDescription}
      />
    </section>
  );
}
