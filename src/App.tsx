import React, { useEffect, useState } from 'react';
import { onToast } from './engine/forgeEngine';
import { ProjectView } from './components/ProjectView';
import { StudioView } from './components/StudioView';
import { TextureSendDialog } from './components/TextureSendDialog';
import { WelcomeScreen } from './components/WelcomeScreen';
import { useForgeStore } from './store/useForgeStore';

interface ToastItem {
  id: number;
  message: string;
}

export const App: React.FC = () => {
  const screen = useForgeStore((s) => s.screen);
  const textureSend = useForgeStore((s) => s.textureSend);
  const closeTextureSend = useForgeStore((s) => s.closeTextureSend);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => {
    let nextId = 1;
    return onToast((msg) => {
      const id = nextId++;
      setToasts((prev) => [...prev, { id, message: msg }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 6000);
    });
  }, []);

  return (
    <>
      {screen === 'welcome' && <WelcomeScreen />}
      {screen === 'project' && <ProjectView />}
      {screen === 'studio' && <StudioView />}
      {textureSend && <TextureSendDialog textureId={textureSend.textureId} onClose={closeTextureSend} />}

      {toasts.length > 0 && (
        <div className="toast-stack" role="status" aria-live="polite">
          {toasts.map((t) => (
            <div key={t.id} className="toast">
              <span>{t.message}</span>
              <button
                type="button"
                className="iconbtn"
                aria-label="Dismiss notification"
                onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
              >
                <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                  <path
                    d="M2 2 L8 8 M8 2 L2 8"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
            </div>
          ))}
        </div>
      )}
    </>
  );
};

export default App;
