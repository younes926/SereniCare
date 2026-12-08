import { ArrowRight, Calendar, Check, FileText, HeartHandshake, Pill, ShieldCheck } from 'lucide-react';
import React from 'react';
import { AdSenseUnit } from '../components/AdSenseUnit';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { useApp } from '../context/AppContext';

export const LandingPage: React.FC = () => {
  const { navigate, user } = useApp();

  return (
    <div className="min-h-screen bg-white text-slate-900">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-slate-200">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8 py-4">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="text-lg font-bold tracking-tight text-slate-900 font-display whitespace-nowrap shrink-0"
          >
            SereniCare
          </button>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a
              href="#fonctionnalites"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Fonctionnalités
            </a>
            <a
              href="#roles"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Rôles familiaux
            </a>
            <a
              href="#tarifs"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Tarifs
            </a>
            <button
              type="button"
              onClick={() => navigate(user ? '/dashboard' : '/login')}
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              {user ? 'Espace famille' : 'Connexion'}
            </button>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => navigate(user ? '/dashboard' : '/register')}
              className="rounded-lg bg-[#3B82F6] px-4 py-2 text-xs sm:text-sm font-medium text-white hover:bg-blue-600 transition-colors whitespace-nowrap shrink-0"
            >
              {user ? 'Ouvrir le tableau de bord' : 'Créer un compte'}
            </button>
          </div>
        </div>
      </header>

      <main>
        {/* Hero Section */}
        <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-10 pb-16 lg:pt-16 lg:pb-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-xs font-medium text-[#3B82F6]">
                Coordination familiale <span aria-hidden="true">·</span> Santé des seniors
              </p>
              <h1
                className="mt-4 font-display font-bold tracking-tight text-slate-900 leading-[1.12]"
                style={{ fontSize: 'clamp(2.25rem, 4vw, 3.5rem)', textWrap: 'balance' }}
              >
                Accompagnez vos proches âgés avec clarté et sérénité
              </h1>
              <p className="mt-5 text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl">
                SereniCare réunit toute la famille autour des traitements quotidiens, des rendez-vous médicaux, des
                ordonnances et des contacts d’urgence dans un espace partagé et sécurisé.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => navigate(user ? '/dashboard' : '/register')}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#3B82F6] px-6 py-3 text-sm font-medium text-white hover:bg-blue-600 transition-colors whitespace-nowrap"
                >
                  {user ? 'Accéder au tableau de bord' : 'Démarrer gratuitement'}
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/login')}
                  className="rounded-lg border border-slate-200 bg-white px-5 py-3 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
                >
                  J’ai déjà un compte
                </button>
                <PWAInstallButton />
              </div>
              <div className="mt-8 pt-6 border-t border-slate-100 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-500">
                <span>1 senior gratuit sans carte bancaire</span>
                <span aria-hidden="true">·</span>
                <span>Contrôle d’accès par rôle</span>
                <span aria-hidden="true">·</span>
                <span>Application web et mobile installable</span>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-full min-h-[280px] sm:min-h-[360px] overflow-hidden rounded-2xl border border-slate-200 bg-slate-100">
                <img
                  src="/src/assets/images/hero_serenicare_family_1796650752358.jpg"
                  alt="Une aidante familiale consulte le dossier de soins avec sa mère sur tablette"
                  referrerPolicy="no-referrer"
                  decoding="async"
                  fetchPriority="high"
                  className="h-full w-full object-cover"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Capabilities Bento Grid */}
        <section id="fonctionnalites" className="border-t border-slate-200 bg-slate-50 py-16 lg:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                Une plateforme unique pour chaque étape du suivi
              </h2>
              <p className="mt-3 text-base text-slate-600">
                Fini les messages dispersés entre frères, sœurs et aidants. Chaque information médicale reste à jour
                et accessible en quelques secondes.
              </p>
            </div>

            <div className="mt-10 grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Feature 1 (span 2) */}
              <div className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 flex flex-col justify-between gap-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
                  <div>
                    <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-[#3B82F6]">
                      <Pill className="h-5 w-5" />
                    </div>
                    <h3 className="mt-4 font-display text-xl font-semibold text-slate-900">
                      01. Suivi des médicaments et historique
                    </h3>
                    <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                      Enregistrez chaque traitement avec dosage, horaire et fréquence. Les aidants valident en un geste
                      les prises effectuées ou signalent un oubli avec alerte immédiate.
                    </p>
                  </div>
                  <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-100 aspect-[4/3]">
                    <img
                      src="/src/assets/images/landing_care_coordination_1796650752652.jpg"
                      alt="Pilulier hebdomadaire et carnet de suivi médical"
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover"
                    />
                  </div>
                </div>
              </div>

              {/* Feature 2 */}
              <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 flex flex-col justify-between">
                <div>
                  <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-[#3B82F6]">
                    <Calendar className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 font-display text-xl font-semibold text-slate-900">
                    02. Calendrier médical partagé
                  </h3>
                  <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                    Consultez tous les rendez-vous en vue calendrier mensuelle ou en liste chronologique avec lieu,
                    statut et compte rendu.
                  </p>
                </div>
                <div className="mt-6 pt-4 border-t border-slate-100 text-xs text-slate-500">
                  Rappels automatiques <span aria-hidden="true">·</span> Vue liste & calendrier
                </div>
              </div>

              {/* Feature 3 */}
              <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 flex flex-col justify-between">
                <div>
                  <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-[#3B82F6]">
                    <FileText className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 font-display text-xl font-semibold text-slate-900">
                    03. Documents médicaux classés
                  </h3>
                  <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                    Centralisez ordonnances, bilans d’analyses, radios et comptes rendus hospitaliers par senior et
                    téléchargez-les lors des consultations.
                  </p>
                </div>
                <div className="mt-6 pt-4 border-t border-slate-100 text-xs text-slate-500">
                  Ordonnances <span aria-hidden="true">·</span> Analyses <span aria-hidden="true">·</span> Radios
                </div>
              </div>

              {/* Feature 4 (span 2) */}
              <div className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 flex flex-col justify-between gap-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
                  <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-100 aspect-[4/3]">
                    <img
                      src="/src/assets/images/landing_family_support_1796650757150.jpg"
                      alt="Un père âgé et son fils marchant ensemble dans un parc"
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div>
                    <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-[#3B82F6]">
                      <HeartHandshake className="h-5 w-5" />
                    </div>
                    <h3 className="mt-4 font-display text-xl font-semibold text-slate-900">
                      04. Fiche vitale et contacts d’urgence
                    </h3>
                    <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                      Groupe sanguin, allergies, antécédents médicaux et numéros d’urgence (médecin traitant, proche
                      référent, SSIAD) restent accessibles immédiatement et exportables en PDF.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Family Roles Section */}
        <section id="roles" className="border-t border-slate-200 bg-white py-16 lg:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                Des permissions adaptées à chaque membre de la famille
              </h2>
              <p className="mt-3 text-base text-slate-600">
                Le premier compte crée automatiquement l’espace familial avec le rôle Propriétaire. Invitez ensuite vos
                proches selon leur implication.
              </p>
            </div>

            <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {[
                {
                  role: 'Propriétaire',
                  desc: 'Accès complet à la plateforme, gestion des rôles, suppression de membres et gestion de l’abonnement.',
                },
                {
                  role: 'Administrateur',
                  desc: 'Création et mise à jour des dossiers seniors, médicaments, rendez-vous et documents médicaux.',
                },
                {
                  role: 'Aidant',
                  desc: 'Validation quotidienne des prises de médicaments et consultation des dossiers et rendez-vous.',
                },
                {
                  role: 'Observateur',
                  desc: 'Accès en lecture seule pour rester informé de l’état de santé et des prochains rendez-vous.',
                },
              ].map((item) => (
                <div key={item.role} className="rounded-xl border border-slate-200 bg-white p-6">
                  <ShieldCheck className="h-5 w-5 text-[#3B82F6]" />
                  <h3 className="mt-3 font-display text-base font-semibold text-slate-900">{item.role}</h3>
                  <p className="mt-2 text-sm text-slate-600 leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Pricing Section */}
        <section id="tarifs" className="border-t border-slate-200 bg-slate-50 py-16 lg:py-24">
          <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto">
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                Une tarification claire pour les familles
              </h2>
              <p className="mt-3 text-base text-slate-600">
                Commencez gratuitement pour un parent, puis passez à Premium à tout moment si vos besoins évoluent.
              </p>
            </div>

            <div className="mt-10 grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
              {/* Free Plan */}
              <div className="rounded-2xl border border-slate-200 bg-white p-8 flex flex-col justify-between">
                <div>
                  <p className="text-sm font-medium text-slate-500">Pour démarrer simplement</p>
                  <h3 className="mt-1 font-display text-2xl font-bold text-slate-900">Gratuit</h3>
                  <p className="mt-4 flex items-baseline gap-1">
                    <span className="font-mono text-4xl font-bold text-slate-900 tabular-nums">0 €</span>
                    <span className="text-sm text-slate-500">/ mois</span>
                  </p>
                  <ul className="mt-6 space-y-3 text-sm text-slate-700">
                    <li className="flex items-center gap-2.5">
                      <Check className="h-4 w-4 text-[#16A34A] shrink-0" />
                      <span>Jusqu’à 1 senior suivi</span>
                    </li>
                    <li className="flex items-center gap-2.5">
                      <Check className="h-4 w-4 text-[#16A34A] shrink-0" />
                      <span>Jusqu’à 2 aidants familiaux</span>
                    </li>
                    <li className="flex items-center gap-2.5">
                      <Check className="h-4 w-4 text-[#16A34A] shrink-0" />
                      <span>20 documents médicaux stockés</span>
                    </li>
                    <li className="flex items-center gap-2.5">
                      <Check className="h-4 w-4 text-[#16A34A] shrink-0" />
                      <span>Suivi des médicaments et agenda partagé</span>
                    </li>
                  </ul>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/register')}
                  className="mt-8 w-full rounded-lg border border-slate-300 bg-white py-2.5 text-sm font-medium text-slate-900 hover:bg-slate-50 transition-colors"
                >
                  Créer un compte gratuit
                </button>
              </div>

              {/* Premium Plan */}
              <div className="rounded-2xl border border-[#3B82F6] bg-white p-8 flex flex-col justify-between">
                <div>
                  <p className="text-sm font-medium text-[#3B82F6]">Pour toute la famille</p>
                  <h3 className="mt-1 font-display text-2xl font-bold text-slate-900">Premium</h3>
                  <p className="mt-4 flex items-baseline gap-1">
                    <span className="font-mono text-4xl font-bold text-slate-900 tabular-nums">4,99 €</span>
                    <span className="text-sm text-slate-500">/ mois</span>
                  </p>
                  <ul className="mt-6 space-y-3 text-sm text-slate-700">
                    <li className="flex items-center gap-2.5">
                      <Check className="h-4 w-4 text-[#16A34A] shrink-0" />
                      <span>Seniors suivis illimités</span>
                    </li>
                    <li className="flex items-center gap-2.5">
                      <Check className="h-4 w-4 text-[#16A34A] shrink-0" />
                      <span>Membres et aidants illimités</span>
                    </li>
                    <li className="flex items-center gap-2.5">
                      <Check className="h-4 w-4 text-[#16A34A] shrink-0" />
                      <span>Documents médicaux illimités</span>
                    </li>
                    <li className="flex items-center gap-2.5">
                      <Check className="h-4 w-4 text-[#16A34A] shrink-0" />
                      <span>Export PDF complet des fiches médicales</span>
                    </li>
                    <li className="flex items-center gap-2.5">
                      <Check className="h-4 w-4 text-[#16A34A] shrink-0" />
                      <span>Historique complet des prises et paiements Stripe</span>
                    </li>
                  </ul>
                </div>
                <button
                  type="button"
                  onClick={() => navigate(user ? '/subscription' : '/register')}
                  className="mt-8 w-full rounded-lg bg-[#3B82F6] py-2.5 text-sm font-medium text-white hover:bg-blue-600 transition-colors"
                >
                  Passer Premium
                </button>
              </div>
            </div>
          </div>
        </section>

        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6">
          <AdSenseUnit placement="landing" />
        </div>
      </main>

      <footer className="border-t border-slate-200 bg-white py-10">
        <div className="mx-auto flex max-w-7xl flex-col sm:flex-row items-center justify-between gap-4 px-4 sm:px-6 lg:px-8 text-sm text-slate-500">
          <div className="flex items-center gap-4">
            <span className="font-display font-bold text-slate-900">SereniCare</span>
            <span>© {new Date().getFullYear()} SereniCare. Tous droits réservés.</span>
          </div>
          <div className="flex items-center gap-6">
            <button type="button" onClick={() => navigate('/login')} className="hover:text-slate-900">
              Connexion
            </button>
            <button type="button" onClick={() => navigate('/register')} className="hover:text-slate-900">
              Inscription
            </button>
            <PWAInstallButton />
          </div>
        </div>
      </footer>
    </div>
  );
};
