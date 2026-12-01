import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { exhibits } from './data/exhibits';
import { createGallery } from './lib/galleryScene';
import './explore-color.css';

const entrance = (index: number) => ({ '--enter-delay': `${250 + index * 60}ms` }) as CSSProperties;

export function ExploreColor() {
  const host = useRef<HTMLDivElement>(null);
  const gallery = useRef<ReturnType<typeof createGallery> | null>(null);
  const [entered, setEntered] = useState(false);
  const [failure, setFailure] = useState('');
  const [focus, setFocus] = useState<number | null>(null);
  const focused = focus === null ? null : exhibits[focus];

  useEffect(() => {
    const stage = host.current;
    if (!stage) return;
    let unavailable = false;

    function disposeGallery() {
      gallery.current?.dispose();
      gallery.current = null;
    }

    function showFailure(reason: string) {
      unavailable = true;
      setFailure(reason);
      disposeGallery();
    }

    function mountGallery() {
      if (!stage || gallery.current || unavailable) return;
      setEntered(false);
      setFocus(null);
      try {
        gallery.current = createGallery(stage, { onEnter: () => setEntered(true), onFocus: setFocus, onError: showFailure });
      } catch (error) {
        showFailure(error instanceof Error ? error.message : 'WebGL could not start.');
      }
    }

    function restoreGallery(event: PageTransitionEvent) {
      if (event.persisted) mountGallery();
    }

    mountGallery();
    window.addEventListener('pagehide', disposeGallery);
    window.addEventListener('pageshow', restoreGallery);
    return () => {
      window.removeEventListener('pagehide', disposeGallery);
      window.removeEventListener('pageshow', restoreGallery);
      disposeGallery();
    };
  }, []);

  useEffect(() => {
    if (failure) return;
    function keydown(event: KeyboardEvent) {
      if (event.key === 'Escape') gallery.current?.stepBack();
      if (['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown'].includes(event.key)) {
        event.preventDefault();
        gallery.current?.step(event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 1);
      }
    }
    window.addEventListener('keydown', keydown);
    return () => window.removeEventListener('keydown', keydown);
  }, [failure]);

  return (
    <div className="colour-exhibition" data-entered={entered}>
      <header className="exhibition-header">
        <a className="exhibition-logo" href="/" aria-label="Nerolac Colour Studio home" style={entrance(5)}>
          <img src="/brand/Nerolac%20Logo.png" alt="Kansai Paint Nerolac" width="203" height="49" />
        </a>
        <nav aria-label="Primary navigation">
          <a href="/" style={entrance(6)}>Home</a>
          <a href="/visualiser" style={entrance(7)}>Visualiser</a>
        </nav>
      </header>

      <main>
        {failure ? (
          <section className="exhibition-compatibility" aria-labelledby="exhibition-compatibility-title">
            <h1 id="exhibition-compatibility-title">Explore Color</h1>
            <p role="status">This gallery requires WebGL. {failure}</p>
          </section>
        ) : (
          <section className="exhibition-gallery" aria-label="3D colour gallery">
            <div ref={host} className="exhibition-stage" tabIndex={0} aria-label="Curved gallery. Use the arrow keys to walk and Escape to step back." />
            <div className="exhibition-veil" aria-hidden="true" />
            <div className="exhibition-arrows" aria-label="Gallery navigation" role="group">
              <button type="button" onClick={() => gallery.current?.step(-1)} aria-label="Previous gallery position">
                <ArrowLeft size={20} aria-hidden="true" />
              </button>
              <button type="button" onClick={() => gallery.current?.step(1)} aria-label="Next gallery position">
                <ArrowRight size={20} aria-hidden="true" />
              </button>
            </div>
            <div className="exhibition-hint" aria-live="polite">
              <span className="exhibition-mask"><span style={entrance(0)}>{focused ? `${focused.shade.name} · ${focused.shade.officialCode}` : 'Scroll or drag to walk'}</span></span>
              <span className="exhibition-mask"><span style={entrance(1)}>{focused ? `With ${focused.companion.name} · ${focused.companion.officialCode}` : 'Select an exhibit to look closer'}</span></span>
              {focused && <button type="button" className="exhibition-back" onClick={() => gallery.current?.stepBack()}>Step back <kbd>Esc</kbd></button>}
            </div>
            <div className="exhibition-caption">
              <p className="exhibition-kicker exhibition-mask"><span style={entrance(2)}>Nerolac Colour Studio</span></p>
              <h1 className="exhibition-title exhibition-mask">
                <span style={entrance(3)}><span>Explore</span>{' '}<span>Color</span></span>
              </h1>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
