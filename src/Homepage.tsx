import { useEffect, useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { ChatLauncher } from './components/ChatLauncher';
import './homepage.css';

const slides = [
  'slide-01-sage-living-room.png',
  'slide-02-dusty-blue-living-room.png',
  'slide-03-terracotta-dining-room.png',
  'slide-04-taupe-bedroom.png',
  'slide-05-warm-ivory-living-room.png',
];
const nextSlide = (index: number) => (index + 1) % slides.length;
const reducedMotion = '(prefers-reduced-motion: reduce)';

export function Homepage() {
  const [frame, setFrame] = useState({ current: 0, previous: -1 });
  const [requested, setRequested] = useState<number | null>(null);
  const [ready, setReady] = useState(false);
  const [motionAllowed, setMotionAllowed] = useState(() => !matchMedia(reducedMotion).matches);
  const [visible, setVisible] = useState(() => !document.hidden);
  const images = useRef(new Map<number, HTMLImageElement>());
  const { current, previous } = frame;
  const rotating = motionAllowed && visible;

  useEffect(() => {
    const preference = matchMedia(reducedMotion);
    const updateMotion = (event: MediaQueryListEvent) => {
      setMotionAllowed(!event.matches);
      if (event.matches) setRequested(null);
    };
    const visibility = () => setVisible(!document.hidden);
    preference.addEventListener('change', updateMotion);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      preference.removeEventListener('change', updateMotion);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, []);

  useEffect(() => {
    if (!ready || !rotating || requested !== null) return;
    const timer = window.setTimeout(() => setRequested(nextSlide(current)), 6000);
    return () => window.clearTimeout(timer);
  }, [current, ready, requested, rotating]);

  useEffect(() => {
    if (requested === null || requested === current) return;
    const image = images.current.get(requested);
    let cancelled = false;
    image?.decode().then(() => {
      if (cancelled) return;
      setFrame({ current: requested, previous: current });
      setRequested(null);
    }, () => {
      if (!cancelled) setRequested(null);
    });
    return () => { cancelled = true; };
  }, [current, requested]);

  const layers = new Set([current, previous, requested ?? (ready && rotating ? nextSlide(current) : -1)]);

  return (
    <div className="studio-home">
      <div className="studio-brand-strip" aria-hidden="true" />
      <header className="studio-header">
        <div className="studio-identity">
          <a href="/" aria-label="Nerolac Colour Studio home">
            <img src="/brand/Nerolac%20Logo.png" alt="Kansai Paint Nerolac" width="203" height="49" />
          </a>
        </div>
        <nav className="studio-nav" aria-label="Primary navigation">
          <span className="studio-nav-colours" role="link" aria-disabled="true">Colours</span>
          <a className="studio-nav-explore" href="/explore-color">Explore Color</a>
          <a href="/visualiser">Visualiser</a>
        </nav>
      </header>

      <main>
        <section className="studio-hero" aria-labelledby="studio-heading">
          <div className="studio-backdrop" aria-hidden="true" data-playing={rotating}>
            {[...layers].filter(index => index >= 0).map(index => (
              <img
                key={index}
                ref={element => {
                  if (element) images.current.set(index, element);
                  else images.current.delete(index);
                }}
                src={`/homepage-slides/${slides[index]}`}
                alt=""
                fetchPriority={index === current || index === requested ? 'high' : 'low'}
                data-layer={index === current ? 'current' : index === previous ? 'previous' : 'preload'}
                data-fade={index === current && previous >= 0}
                onLoad={index === current && !ready ? () => setReady(true) : undefined}
              />
            ))}
          </div>

          <div className="studio-hero-content">
            <div className="studio-copy">
              <h1 id="studio-heading">A new <em>feeling</em> for every wall.</h1>
              <p>Explore Nerolac colours. See how a change of shade can change the way home feels.</p>
              <div className="studio-hero-actions">
                <a className="studio-action studio-primary" href="/visualiser">
                  Start Visualising <ArrowRight size={18} aria-hidden="true" />
                </a>
              </div>
            </div>
          </div>
        </section>
      </main>
      <ChatLauncher />
    </div>
  );
}
