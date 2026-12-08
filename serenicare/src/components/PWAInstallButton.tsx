import { Download, Smartphone, X } from 'lucide-react';
import React, { useState } from 'react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ variant?: 'compact' | 'full' }> = ({ variant = 'compact' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        className={
          variant === 'full'
            ? 'inline-flex items-center justify-center gap-2 rounded-lg bg-[#3B82F6] px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-600 transition-colors whitespace-nowrap shrink-0'
            : 'inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0'
        }
      >
        {isIOS && !isInstallable ? <Smartphone className="h-3.5 w-3.5" /> : <Download className="h-3.5 w-3.5" />}
        <span>{isIOS && !isInstallable ? 'Installer sur iOS' : 'Installer l’application'}</span>
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 shadow-xl text-left">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                {isIOS ? 'Installer SereniCare sur iOS' : 'Installer SereniCare'}
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                aria-label="Fermer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {isIOS ? (
              <ol className="mt-3 space-y-2 text-sm text-slate-600">
                <li>1. Appuyez sur le bouton Partager dans la barre Safari.</li>
                <li>2. Faites défiler et sélectionnez « Sur l’écran d’accueil ».</li>
                <li>3. Confirmez pour accéder à SereniCare comme une application native.</li>
              </ol>
            ) : (
              <ol className="mt-3 space-y-2 text-sm text-slate-600">
                <li>1. Ouvrez SereniCare directement dans son propre onglet (hors aperçu).</li>
                <li>2. Dans Chrome, Edge ou Android, cliquez sur l’icône d’installation dans la barre d’adresse ou dans le menu « Installer l’application ».</li>
                <li>3. L’application s’ajoute à votre écran d’accueil ou bureau avec accès hors ligne.</li>
              </ol>
            )}
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full rounded-lg bg-slate-900 py-2 text-sm font-medium text-white hover:bg-slate-800"
            >
              Compris
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed bottom-4 left-4 z-50 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-800 shadow-sm">
      Mode hors ligne — Les données enregistrées restent consultables.
    </div>
  );
};
