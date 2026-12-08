import { AlertCircle, Check, CheckCircle2, ExternalLink, Loader2 } from 'lucide-react';
import React, { useState } from 'react';
import { AppShell } from '../components/AppShell';
import { useApp } from '../context/AppContext';
import { careService } from '../services/careService';
import { canManageSubscription } from '../types/database';

export const SubscriptionPage: React.FC = () => {
  const { workspace, workspaceLoading, family, role, isPremium } = useApp();
  const payments = workspace?.payments || [];
  const params = new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '');
  const checkoutState = params.get('checkout');

  const [loadingCheckout, setLoadingCheckout] = useState(false);
  const [loadingPortal, setLoadingPortal] = useState(false);
  const [stripeRedirectUrl, setStripeRedirectUrl] = useState<{ url: string; label: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isInIframe = (() => {
    try {
      return typeof window !== 'undefined' && window.self !== window.top;
    } catch {
      return true;
    }
  })();

  const handleCheckout = async () => {
    if (!family) {
      setError('Aucun espace famille actif détecté. Actualisez la page ou reconnectez-vous.');
      return;
    }
    setError(null);
    setStripeRedirectUrl(null);
    setLoadingCheckout(true);
    try {
      const url = await careService.startStripeCheckout(family.id);
      if (!url) {
        setError('URL de paiement Stripe non reçue.');
        return;
      }
      setStripeRedirectUrl({ url, label: 'Ouvrir le paiement sécurisé Stripe' });
      if (!isInIframe) {
        window.location.assign(url);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur Stripe Checkout.');
    } finally {
      setLoadingCheckout(false);
    }
  };

  const handlePortal = async () => {
    if (!family) {
      setError('Aucun espace famille actif détecté. Actualisez la page ou reconnectez-vous.');
      return;
    }
    setError(null);
    setStripeRedirectUrl(null);
    setLoadingPortal(true);
    try {
      const url = await careService.openStripePortal(family.id);
      if (!url) {
        setError('URL du portail Stripe non reçue.');
        return;
      }
      setStripeRedirectUrl({ url, label: 'Ouvrir le portail client Stripe' });
      if (!isInIframe) {
        window.location.assign(url);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur Customer Portal Stripe.');
    } finally {
      setLoadingPortal(false);
    }
  };

  return (
    <AppShell
      title="Abonnement & Facturation"
      subtitle="Gérez votre formule SereniCare et vos paiements Stripe."
    >
      {checkoutState === 'success' && (
        <div className="mb-6 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-[#16A34A]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>Paiement confirmé. Votre abonnement Premium est actif dès réception de la confirmation Stripe.</span>
        </div>
      )}
      {checkoutState === 'cancelled' && (
        <div className="mb-6 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800">
          Le paiement Stripe a été annulé. Votre formule actuelle reste inchangée.
        </div>
      )}
      {stripeRedirectUrl && (
        <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50 px-5 py-4">
          <div className="text-xs text-slate-700">
            <p className="font-semibold text-slate-900">Session Stripe prête</p>
            <p className="mt-0.5">
              Pour des raisons de sécurité bancaire, la page Stripe s’ouvre dans un nouvel onglet.
            </p>
          </div>
          <a
            href={stripeRedirectUrl.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#3B82F6] px-4 py-2 text-xs font-medium text-white hover:bg-blue-600 whitespace-nowrap shrink-0"
          >
            {stripeRedirectUrl.label}
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      )}
      {(loadingCheckout || loadingPortal) && (
        <div
          role="status"
          aria-live="polite"
          className="mb-6 flex items-center gap-2.5 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-xs font-medium text-[#3B82F6]"
        >
          <Loader2 className="h-4 w-4 animate-spin shrink-0" />
          <span>
            {loadingCheckout
              ? 'Préparation de votre session de paiement sécurisée Stripe...'
              : 'Connexion au portail client Stripe en cours...'}
          </span>
        </div>
      )}
      {error && (
        <div className="mb-6 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-[#DC2626]">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {workspaceLoading && !workspace ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-12 flex flex-col items-center justify-center text-center">
          <Loader2 className="h-6 w-6 animate-spin text-[#3B82F6]" />
          <p className="mt-3 text-sm font-medium text-slate-600">Chargement de votre formule et historique...</p>
        </div>
      ) : (
      <>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Plan Gratuit */}
        <div className={`rounded-2xl border bg-white p-7 ${!isPremium ? 'border-slate-900' : 'border-slate-200'}`}>
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold text-slate-900">Gratuit</h2>
            {!isPremium && <span className="text-xs font-semibold text-slate-900">Formule actuelle</span>}
          </div>
          <p className="mt-3 flex items-baseline gap-1">
            <span className="font-mono text-3xl font-bold text-slate-900 tabular-nums">0 €</span>
            <span className="text-xs text-slate-500">/ mois</span>
          </p>
          <ul className="mt-6 space-y-2.5 text-sm text-slate-700">
            <li className="flex items-center gap-2">
              <Check className="h-4 w-4 text-[#16A34A] shrink-0" />
              <span>1 senior suivi</span>
            </li>
            <li className="flex items-center gap-2">
              <Check className="h-4 w-4 text-[#16A34A] shrink-0" />
              <span>2 aidants familiaux</span>
            </li>
            <li className="flex items-center gap-2">
              <Check className="h-4 w-4 text-[#16A34A] shrink-0" />
              <span>20 documents médicaux</span>
            </li>
          </ul>
        </div>

        {/* Plan Premium */}
        <div className={`rounded-2xl border bg-white p-7 flex flex-col justify-between ${isPremium ? 'border-[#3B82F6]' : 'border-slate-200'}`}>
          <div>
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-slate-900">Premium</h2>
              {isPremium && <span className="text-xs font-semibold text-[#3B82F6]">Formule active</span>}
            </div>
            <p className="mt-3 flex items-baseline gap-1">
              <span className="font-mono text-3xl font-bold text-slate-900 tabular-nums">4,99 €</span>
              <span className="text-xs text-slate-500">/ mois</span>
            </p>
            <ul className="mt-6 space-y-2.5 text-sm text-slate-700">
              <li className="flex items-center gap-2">
                <Check className="h-4 w-4 text-[#16A34A] shrink-0" />
                <span>Seniors illimités</span>
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-4 w-4 text-[#16A34A] shrink-0" />
                <span>Membres et aidants illimités</span>
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-4 w-4 text-[#16A34A] shrink-0" />
                <span>Documents médicaux illimités</span>
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-4 w-4 text-[#16A34A] shrink-0" />
                <span>Export PDF complet des dossiers</span>
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-4 w-4 text-[#16A34A] shrink-0" />
                <span>Historique complet et support prioritaire</span>
              </li>
            </ul>
          </div>

          <div className="mt-7 pt-5 border-t border-slate-100 space-y-2.5">
            {!canManageSubscription(role) ? (
              <p className="text-xs text-slate-500">
                Seul le propriétaire de la famille peut souscrire ou modifier l’abonnement.
              </p>
            ) : isPremium ? (
              <button
                type="button"
                disabled={loadingPortal || workspaceLoading}
                aria-busy={loadingPortal}
                onClick={handlePortal}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white py-2.5 text-sm font-medium text-slate-900 hover:bg-slate-50 disabled:opacity-60 disabled:cursor-not-allowed transition-opacity"
              >
                {loadingPortal ? <Loader2 className="h-4 w-4 animate-spin" /> : <ExternalLink className="h-4 w-4" />}
                <span>{loadingPortal ? 'Ouverture du portail Stripe...' : 'Gérer l’abonnement (Customer Portal)'}</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={loadingCheckout || workspaceLoading}
                aria-busy={loadingCheckout}
                onClick={handleCheckout}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#3B82F6] py-2.5 text-sm font-medium text-white hover:bg-blue-600 disabled:opacity-60 disabled:cursor-not-allowed transition-opacity"
              >
                {loadingCheckout && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>{loadingCheckout ? 'Préparation du paiement...' : 'Passer Premium · 4,99 €/mois'}</span>
              </button>
            )}
            {stripeRedirectUrl && (
              <a
                href={stripeRedirectUrl.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[#3B82F6] bg-blue-50 py-2.5 text-sm font-medium text-[#3B82F6] hover:bg-blue-100 transition-colors"
              >
                {stripeRedirectUrl.label}
                <ExternalLink className="h-4 w-4" />
              </a>
            )}
          </div>
        </div>
      </div>

      {/* Historique des paiements */}
      <div className="mt-6 rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="font-display text-base font-semibold text-slate-900">Historique des paiements</h3>
        </div>
        {payments.length === 0 ? (
          <p className="p-6 text-center text-sm text-slate-500">Aucun paiement enregistré pour le moment.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Montant</th>
                  <th className="px-4 py-3">Statut</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600 tabular-nums">
                      {new Date(p.created_at).toLocaleDateString('fr-FR')}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900 tabular-nums">
                      {(p.amount / 100).toFixed(2).replace('.', ',')} €
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-[#16A34A] capitalize">{p.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      </>
      )}
    </AppShell>
  );
};
