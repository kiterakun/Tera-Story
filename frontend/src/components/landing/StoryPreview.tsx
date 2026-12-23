import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight, BookOpen, Check, Compass, GitBranch, MapPin, Pause,
  PenLine, Play, RotateCcw, UserRound, Users,
} from 'lucide-react';
import { useInView } from '../../hooks/useInView';
import type { Translations } from '../../i18n';
import atlas from '../../assets/landing/atlas.webp';
import crossing from '../../assets/landing/crossing.webp';
import './story-preview.css';

type Stage = 'world' | 'character' | 'choice' | 'result';
type Branch = 0 | 1;
const stages = ['world', 'character', 'choice', 'result'] as const;
const icons = [Compass, UserRound, GitBranch, BookOpen] as const;

function Scene({ stage, branch, story }: {
  stage: Stage;
  branch: Branch | null;
  story: Translations['storyPreview'];
}) {
  const illustration = stage === 'world' || stage === 'character' ? atlas : crossing;
  const panel = stage === 'result' ? (branch === 0 ? 'middle' : 'right')
    : stage === 'character' ? 'middle' : 'left';
  return (
    <div className="ts-scene" data-scene={stage} data-panel={panel} aria-hidden="true">
      <img src={illustration} alt="" loading="lazy" width="1774" height="887" />
      {stage !== 'world' && (
        <div className="ts-atmosphere"><i /><i /><i /></div>
      )}
      {stage === 'world' && (
        <div className="ts-route">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" fill="none">
            <path d="M20 73 C18 47 61 74 50 48 S80 42 77 21"
              pathLength="1" vectorEffect="non-scaling-stroke" stroke="currentColor" strokeWidth="2" />
          </svg>
          {story.locations.map(place => (
            <span key={place}><MapPin size={15} />{place}</span>
          ))}
        </div>
      )}
    </div>
  );
}

export function StoryPreview({ t, signedIn }: { t: Translations; signedIn: boolean }) {
  const story = t.storyPreview;
  const [stage, setStage] = useState<Stage>('world');
  const [branch, setBranch] = useState<Branch | null>(null);
  const [name, setName] = useState<string>(story.defaultName);
  const [paused, setPaused] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const { ref, inView } = useInView<HTMLDivElement>({ once: false, rootMargin: '-64px 0px -180px' });
  const introducing = stage === 'world' || stage === 'character';
  const index = stages.indexOf(stage);
  const outcome = branch === null ? null : story.choices[branch];
  const titles = { world: story.world, character: story.character, choice: story.title, result: outcome?.title };
  const pauseLabel = paused ? story.play : story.pause;

  function visit(next: Stage) {
    setPaused(true);
    setStage(next);
    heading.current?.focus({ preventScroll: true });
  }

  function replay() {
    setName(story.defaultName);
    setBranch(null);
    setPaused(false);
    setStage('world');
    heading.current?.focus({ preventScroll: true });
  }

  return (
    <section id="preview" className="ts-tour" aria-labelledby="preview-h">
      <div className="ts-wrap">
        <h2 id="preview-h"><span className="ts-kicker">{story.eyebrow}</span>{story.heading}</h2>
        <ol className="ts-progress">
          {stages.map((step, i) => {
            const Icon = i < index ? Check : icons[i]!;
            return (
              <li key={step} data-complete={i < index}>
                <button type="button" aria-current={stage === step ? 'step' : undefined}
                  disabled={step === 'result' && branch === null}
                  onClick={() => visit(step)}>
                  <span><Icon size={19} aria-hidden="true" /></span>
                  {story.steps[i]}
                </button>
              </li>
            );
          })}
        </ol>

        <div className="ts-folio" ref={ref} data-visible={inView} data-running={inView && !paused}>
          <Scene key={stage} stage={stage} branch={branch} story={story} />
          <div className="ts-page">
            <div className="ts-page-top">
              <p className="ts-kicker">
                {stage === 'result' ? story.result : stage === 'choice' ? story.first : story.steps[index]}
              </p>
              {introducing ? (
                <button type="button" className="ts-playback" aria-label={pauseLabel} title={pauseLabel}
                  onClick={() => setPaused(!paused)}>
                  {paused ? <Play size={16} /> : <Pause size={16} />}
                </button>
              ) : (
                <button type="button" className="ts-replay" aria-label={story.replay} title={story.replay} onClick={replay}>
                  <RotateCcw size={17} />
                </button>
              )}
            </div>
            <h3 ref={heading} tabIndex={-1} aria-live="polite">{titles[stage]}</h3>
            <div key={stage} className="ts-passage" onFocus={() => setPaused(true)}>
              {stage === 'world' && (
                <>
                  <blockquote>{story.idea}</blockquote>
                  <p>{story.worldIntro}</p>
                  <button type="button" className="ts-button ts-primary" onClick={() => visit('character')}>
                    {story.create}<ArrowRight size={17} />
                  </button>
                </>
              )}
              {stage === 'character' && (
                <>
                  <p>{story.profile}</p>
                  <form onSubmit={event => { event.preventDefault(); visit('choice'); }}>
                    <label htmlFor="trial-name">{story.name}</label>
                    <input id="trial-name" value={name} maxLength={30} placeholder={story.defaultName}
                      onChange={event => setName(event.target.value)} autoComplete="off" />
                    <button type="submit" className="ts-button ts-primary">
                      {story.start}<ArrowRight size={17} />
                    </button>
                  </form>
                </>
              )}
              {stage === 'choice' && (
                <>
                  <p className="ts-narrative">{story.prose.replace('{name}', () => name.trim() || story.defaultName)}</p>
                  <fieldset>
                    <legend>{story.question}</legend>
                    {story.choices.map((option, i) => (
                      <button type="button" className="ts-choice" key={option.label}
                        onClick={() => { setBranch(i === 0 ? 0 : 1); visit('result'); }}>
                        {option.label}<ArrowRight size={17} />
                      </button>
                    ))}
                  </fieldset>
                </>
              )}
              {stage === 'result' && outcome && branch !== null && (
                <>
                  <p className="ts-selected"><PenLine size={16} />{outcome.label}</p>
                  <p className="ts-narrative">{outcome.prose}</p>
                  <div className="ts-consequence">
                    {branch === 0 ? <Users size={18} /> : <MapPin size={18} />}
                    <div><strong>{story.updates[branch]}</strong><p>{outcome.effect}</p></div>
                  </div>
                  <div className="ts-branch-actions">
                    <button type="button" onClick={() => visit('choice')}>
                      <RotateCcw size={15} />{story.reset}
                    </button>
                    <Link to={signedIn ? '/worlds' : '/register'}>
                      {signedIn ? t.nav.enterWorlds : story.continue}<ArrowRight size={15} />
                    </Link>
                  </div>
                </>
              )}
            </div>
            {introducing && (
              <div className="ts-clock" key={`clock-${stage}`} aria-hidden="true" onAnimationEnd={() => {
                if (!paused && inView) setStage(stage === 'world' ? 'character' : 'choice');
              }} />
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
