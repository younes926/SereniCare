import React, { useEffect, useRef, useState } from 'react';

declare global {
  interface Window {
    adsbygoogle?: Array<Record<string, unknown>>;
  }
}

interface AdSenseConfig {
  clientId: string;
  landingSlot: string;
  dashboardSlot: string;
}

const DEFAULT_CLIENT_ID = 'ca-pub-8976029480683903';
const DEFAULT_FLUID_SLOT = '2801345462';
const DEFAULT_LAYOUT_KEY = '-fb+5w+4e-db+86';

const CLIENT_REGEX = /^ca-pub-\d{10,20}$/;
const SLOT_REGEX = /^\d{6,20}$/;

function cleanClientId(raw?: string | null): string {
  const v = (raw || '').trim();
  return CLIENT_REGEX.test(v) ? v : DEFAULT_CLIENT_ID;
}

function cleanSlotId(raw?: string | null): string {
  const v = (raw || '').trim();
  return SLOT_REGEX.test(v) ? v : DEFAULT_FLUID_SLOT;
}

const ENV_CLIENT_ID = cleanClientId(import.meta.env.VITE_ADSENSE_CLIENT_ID as string | undefined);
const ENV_LANDING_SLOT = cleanSlotId(import.meta.env.VITE_ADSENSE_SLOT_LANDING as string | undefined);
const ENV_DASHBOARD_SLOT = cleanSlotId(import.meta.env.VITE_ADSENSE_SLOT_DASHBOARD as string | undefined);

let scriptInjected = false;
let cachedHealthConfig: Promise<AdSenseConfig | null> | null = null;

function fetchCachedHealthConfig(): Promise<AdSenseConfig | null> {
  if (!cachedHealthConfig) {
    cachedHealthConfig = fetch('/api/health')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data) return null;
        return {
          clientId: cleanClientId(data.adsenseClientId),
          landingSlot: cleanSlotId(data.adsenseSlots?.landing),
          dashboardSlot: cleanSlotId(data.adsenseSlots?.dashboard),
        };
      })
      .catch(() => null);
  }
  return cachedHealthConfig;
}

function ensureAdSenseScript(clientId: string) {
  if (scriptInjected || typeof document === 'undefined') return;
  const existing = document.querySelector<HTMLScriptElement>(
    'script[src*="pagead2.googlesyndication.com/pagead/js/adsbygoogle.js"]'
  );
  if (existing) {
    scriptInjected = true;
    return;
  }
  const script = document.createElement('script');
  script.async = true;
  script.crossOrigin = 'anonymous';
  script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(clientId)}`;
  document.head.appendChild(script);
  scriptInjected = true;
}

export const AdSenseUnit: React.FC<{
  placement: 'landing' | 'dashboard';
  className?: string;
}> = ({ placement, className = '' }) => {
  const [config, setConfig] = useState<AdSenseConfig>(() => ({
    clientId: ENV_CLIENT_ID,
    landingSlot: ENV_LANDING_SLOT,
    dashboardSlot: ENV_DASHBOARD_SLOT,
  }));
  const pushedRef = useRef(false);

  useEffect(() => {
    ensureAdSenseScript(config.clientId);
  }, [config.clientId]);

  useEffect(() => {
    let active = true;
    fetchCachedHealthConfig().then((resolved) => {
      if (active && resolved) setConfig(resolved);
    });
    return () => {
      active = false;
    };
  }, []);

  const slot = placement === 'landing' ? config.landingSlot : config.dashboardSlot;
  const isFluidDefault = slot === DEFAULT_FLUID_SLOT;

  useEffect(() => {
    if (!config.clientId || !slot || pushedRef.current) return;
    try {
      window.adsbygoogle = window.adsbygoogle || [];
      window.adsbygoogle.push({});
      pushedRef.current = true;
    } catch {
      // Ignore AdSense push errors when blocked by adblockers or before domain approval
    }
  }, [config.clientId, slot]);

  return (
    <div className={className} aria-label="Annonce sponsorisée">
      <ins
        className="adsbygoogle"
        style={{ display: 'block' }}
        data-ad-format={isFluidDefault ? 'fluid' : 'auto'}
        data-ad-layout-key={isFluidDefault ? DEFAULT_LAYOUT_KEY : undefined}
        data-ad-client={config.clientId}
        data-ad-slot={slot}
        data-full-width-responsive={isFluidDefault ? undefined : 'true'}
      />
    </div>
  );
};
