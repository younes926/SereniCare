import { AlertCircle, Download, FileText, Plus, Trash2, Upload, X } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { AppShell } from '../components/AppShell';
import { useApp } from '../context/AppContext';
import { careService } from '../services/careService';
import { canManageCare, FREE_PLAN_LIMITS, type DocumentType } from '../types/database';
import { safeHref } from '../utils/safeUrl';

const DOCUMENT_TYPES: DocumentType[] = ['ordonnance', 'analyse', 'radio', 'compte rendu', 'autre'];

export const DocumentsPage: React.FC = () => {
  const { workspace, family, role, isPremium, refreshWorkspace, navigate } = useApp();
  const seniors = workspace?.seniors || [];
  const documents = workspace?.documents || [];

  const [typeFilter, setTypeFilter] = useState<'all' | DocumentType>('all');
  const [seniorFilter, setSeniorFilter] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const [seniorId, setSeniorId] = useState('');
  const [docType, setDocType] = useState<DocumentType>('ordonnance');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const seniorMap = new Map(seniors.map((s) => [s.id, `${s.first_name} ${s.last_name}`]));
  const canAddMoreDocs = isPremium || documents.length < FREE_PLAN_LIMITS.documents;

  const filteredDocs = useMemo(() => {
    return documents.filter((d) => {
      if (typeFilter !== 'all' && d.document_type !== typeFilter) return false;
      if (seniorFilter !== 'all' && d.senior_id !== seniorFilter) return false;
      return true;
    });
  }, [documents, typeFilter, seniorFilter]);

  const openUploadModal = () => {
    if (seniors.length === 0) {
      navigate('/seniors');
      return;
    }
    setSeniorId(seniors[0].id);
    setDocType('ordonnance');
    setSelectedFile(null);
    setError(null);
    setModalOpen(true);
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!family || !selectedFile) return;
    setUploading(true);
    setError(null);
    try {
      const uploaded = await careService.uploadFile(selectedFile, 'documents');
      await careService.createDocument({
        family_id: family.id,
        senior_id: seniorId,
        file_url: uploaded.url,
        file_name: uploaded.fileName,
        document_type: docType,
      });
      await refreshWorkspace();
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de l’envoi du document.');
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await careService.deleteDocument(id);
      await refreshWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Suppression impossible.');
    }
  };

  return (
    <AppShell
      title="Documents médicaux"
      subtitle={
        isPremium
          ? `${documents.length} documents archivés (illimité)`
          : `${documents.length} / ${FREE_PLAN_LIMITS.documents} documents utilisés sur la formule Gratuite`
      }
      actions={
        canManageCare(role) ? (
          canAddMoreDocs ? (
            <button
              type="button"
              onClick={openUploadModal}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#3B82F6] px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-600 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Ajouter un document
            </button>
          ) : (
            <button
              type="button"
              onClick={() => navigate('/subscription')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#3B82F6] bg-blue-50 px-3.5 py-2 text-xs font-medium text-[#3B82F6] whitespace-nowrap shrink-0"
            >
              Limite 20/20 atteinte · Passer Premium
            </button>
          )
        ) : undefined
      }
    >
      {error && (
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-[#DC2626]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1">
          <button
            type="button"
            onClick={() => setTypeFilter('all')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize transition-colors whitespace-nowrap ${
              typeFilter === 'all' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Tous
          </button>
          {DOCUMENT_TYPES.map((dt) => (
            <button
              key={dt}
              type="button"
              onClick={() => setTypeFilter(dt)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize transition-colors whitespace-nowrap ${
                typeFilter === dt ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {dt}
            </button>
          ))}
        </div>

        <select
          value={seniorFilter}
          onChange={(e) => setSeniorFilter(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
        >
          <option value="all">Tous les seniors</option>
          {seniors.map((s) => (
            <option key={s.id} value={s.id}>
              {s.first_name} {s.last_name}
            </option>
          ))}
        </select>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        {filteredDocs.length === 0 ? (
          <div className="p-10 text-center">
            <FileText className="mx-auto h-8 w-8 text-slate-300" />
            <p className="mt-3 text-sm text-slate-500">Aucun document médical dans cette catégorie.</p>
            {canManageCare(role) && canAddMoreDocs && (
              <button
                type="button"
                onClick={openUploadModal}
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#3B82F6] px-4 py-2 text-xs font-medium text-white hover:bg-blue-600"
              >
                <Upload className="h-3.5 w-3.5" />
                Téléverser un document
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-4 py-3">Document</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Senior</th>
                  <th className="px-4 py-3">Ajouté le</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredDocs.map((doc) => (
                  <tr key={doc.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {doc.file_name || 'Document médical'}
                    </td>
                    <td className="px-4 py-3 text-xs capitalize text-slate-600">{doc.document_type}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{seniorMap.get(doc.senior_id) || '—'}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500 tabular-nums">
                      {new Date(doc.created_at).toLocaleDateString('fr-FR')}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        <a
                          href={safeHref(doc.file_url)}
                          download={doc.file_name || 'document'}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Télécharger
                        </a>
                        {canManageCare(role) && (
                          <button
                            type="button"
                            onClick={() => handleDelete(doc.id)}
                            className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-[#DC2626]"
                            aria-label="Supprimer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <h3 className="font-display text-lg font-bold text-slate-900">Téléverser un document</h3>
              <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg p-1 text-slate-400">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleUpload} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700">Senior concerné</label>
                <select
                  required
                  value={seniorId}
                  onChange={(e) => setSeniorId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  {seniors.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.first_name} {s.last_name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Type de document</label>
                <select
                  required
                  value={docType}
                  onChange={(e) => setDocType(e.target.value as DocumentType)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white capitalize"
                >
                  {DOCUMENT_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Fichier (PDF, PNG, JPG, WEBP, TXT — max 5 Mo)
                </label>
                <input
                  type="file"
                  required
                  accept=".pdf,.png,.jpg,.jpeg,.webp,.txt"
                  onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                  className="mt-1.5 block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-blue-50 file:px-3 file:py-2 file:text-xs file:font-medium file:text-[#3B82F6] hover:file:bg-blue-100"
                />
              </div>
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={uploading || !selectedFile}
                  className="rounded-lg bg-[#3B82F6] px-4 py-2 text-xs font-medium text-white hover:bg-blue-600 disabled:opacity-60"
                >
                  {uploading ? 'Envoi...' : 'Téléverser'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
};
