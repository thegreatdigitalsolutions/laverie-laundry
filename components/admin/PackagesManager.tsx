"use client";

import React, { useState, useMemo, useEffect } from "react";
import Image from "next/image";
import { PackageItem } from "@/data/packages";
import { savePackagesAction } from "@/app/admin/actions";
import {
  Package,
  Edit3,
  Save,
  RotateCcw,
  Check,
  AlertCircle,
  X,
} from "lucide-react";

interface PackagesManagerProps {
  initialPackages: PackageItem[];
}

export default function PackagesManager({ initialPackages }: PackagesManagerProps) {
  const [savedPackages, setSavedPackages] = useState<PackageItem[]>(initialPackages);
  const [packagesList, setPackagesList] = useState<PackageItem[]>(initialPackages);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editForm, setEditForm] = useState<PackageItem | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    setSavedPackages(initialPackages);
    setPackagesList(initialPackages);
  }, [initialPackages]);

  const currentList = useMemo(() => {
    if (editingIndex !== null && editForm !== null) {
      const updated = [...packagesList];
      updated[editingIndex] = editForm;
      return updated;
    }
    return packagesList;
  }, [packagesList, editingIndex, editForm]);

  const hasChanges = useMemo(() => {
    return JSON.stringify(currentList) !== JSON.stringify(savedPackages);
  }, [currentList, savedPackages]);

  const startEdit = (index: number) => {
    setEditingIndex(index);
    setEditForm({ ...packagesList[index] });
    setStatusMessage(null);
  };

  const cancelEdit = () => {
    setEditingIndex(null);
    setEditForm(null);
  };

  const saveCurrentEdit = () => {
    if (!editForm || editingIndex === null) return;
    const originalImage = packagesList[editingIndex].image;
    const updated = [...packagesList];
    updated[editingIndex] = { ...editForm, image: originalImage };
    setPackagesList(updated);
    setEditingIndex(null);
    setEditForm(null);
  };

  const handleReset = () => {
    setPackagesList(savedPackages);
    setEditingIndex(null);
    setEditForm(null);
    setStatusMessage(null);
  };

  const handleSave = async () => {
    if (!hasChanges || isSaving) return;
    setIsSaving(true);
    setStatusMessage(null);
    try {
      const listToSave = currentList;
      const res = await savePackagesAction(listToSave);
      if (res.success) {
        setPackagesList(listToSave);
        setSavedPackages(listToSave);
        setEditingIndex(null);
        setEditForm(null);
        setStatusMessage({
          type: "success",
          text: "Packages successfully saved!",
        });
      } else {
        setStatusMessage({
          type: "error",
          text: res.error || "Failed to save packages.",
        });
      }
    } catch {
      setStatusMessage({
        type: "error",
        text: "Network error while saving.",
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-2xl bg-white dark:bg-[#0D161E] border border-gray-200/80 dark:border-white/[0.08] shadow-xs">
        <div>
          <h2 className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-2">
            <Package className="w-4 h-4 text-[#00C4D4]" />
            <span>Packages ({packagesList.length})</span>
          </h2>
          <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">
            Fixed 5-card layout. All text and pricing fields are editable; images are locked.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {hasChanges && (
            <button
              type="button"
              onClick={handleReset}
              disabled={isSaving}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-gray-700 dark:text-gray-200 bg-gray-100 dark:bg-white/[0.06] hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/30 dark:hover:text-red-400 border border-gray-200 dark:border-white/[0.08] hover:border-red-200 dark:hover:border-red-900/50 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              title="Reset all changes back to last saved version"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleSave}
            disabled={!hasChanges || isSaving}
            className={`inline-flex items-center gap-2 px-5 py-2 rounded-xl text-xs font-bold transition-all ${
              !hasChanges
                ? "bg-gray-200/80 dark:bg-white/[0.06] text-gray-400 dark:text-gray-500 cursor-not-allowed shadow-none"
                : isSaving
                ? "text-gray-950 bg-[#00C4D4] opacity-70 cursor-not-allowed shadow-none"
                : "text-gray-950 bg-[#00C4D4] hover:bg-[#00B4C3] active:scale-[0.99] shadow-md shadow-[#00C4D4]/20 cursor-pointer"
            }`}
          >
            {isSaving ? (
              <>
                <svg className="animate-spin h-3.5 w-3.5 text-gray-950" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                </svg>
                <span>Saving...</span>
              </>
            ) : (
              <>
                <Save className="w-3.5 h-3.5" />
                <span>Save</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Status Feedback Banner */}
      {statusMessage && (
        <div
          className={`p-4 rounded-2xl flex items-start gap-3 text-xs font-medium border ${
            statusMessage.type === "success"
              ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-900/60"
              : "bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-300 border-red-200 dark:border-red-900/60"
          }`}
        >
          {statusMessage.type === "success" ? (
            <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
          )}
          <div className="flex-1 leading-relaxed">{statusMessage.text}</div>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Package Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {packagesList.map((pkg, idx) => (
          <div
            key={pkg.id}
            className="bg-white dark:bg-[#0D161E] rounded-3xl overflow-hidden border border-gray-200/80 dark:border-white/[0.08] shadow-xs flex flex-col justify-between"
          >
            <div>
              {/* Fixed Image Preview */}
              <div className="relative h-44 w-full bg-gray-100 dark:bg-[#13222E]">
                <Image
                  src={pkg.image}
                  alt={pkg.title}
                  fill
                  sizes="(max-width: 768px) 100vw, 33vw"
                  className="object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
                <div className="absolute bottom-3 left-4 right-4 text-white">
                  <h3 className="text-base font-bold leading-snug">
                    {pkg.title_id || pkg.title}
                    {(pkg.titleSecondary_id || pkg.titleSecondary) && (
                      <span className="text-[#8EE0D2] font-normal">
                        {" "}- {pkg.titleSecondary_id || pkg.titleSecondary}
                      </span>
                    )}
                  </h3>
                </div>
              </div>

              <div className="p-5 space-y-3">
                <p className="text-xs italic text-gray-500 dark:text-gray-400 line-clamp-2">
                  &ldquo;{pkg.quote_id || pkg.quote}&rdquo;
                </p>

                <p className="text-xs text-gray-700 dark:text-slate-300 leading-relaxed line-clamp-3">
                  {pkg.description_id || pkg.description}
                </p>

                <div className="pt-2 border-t border-gray-100 dark:border-white/[0.06] text-xs">
                  <span className="font-semibold text-[#008C99] dark:text-[#8EE0D2]">
                    {pkg.price_id || pkg.price}
                  </span>
                </div>
              </div>
            </div>

            <div className="px-5 pb-5 pt-2">
              <button
                type="button"
                onClick={() => startEdit(idx)}
                className="w-full h-10 px-4 rounded-xl bg-gray-100 dark:bg-[#13222E] hover:bg-gray-200 dark:hover:bg-[#182C3D] text-xs font-semibold text-gray-800 dark:text-gray-200 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Edit</span>
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Edit Package Dialog Modal */}
      {editingIndex !== null && editForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150 overflow-y-auto">
          <div className="bg-white dark:bg-[#0D161E] border border-gray-200 dark:border-white/10 rounded-3xl p-6 max-w-lg w-full shadow-2xl space-y-4 my-8 max-h-[90vh] overflow-y-auto animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-2 border-b border-gray-100 dark:border-white/[0.08]">
              <h3 className="font-bold text-sm text-gray-900 dark:text-white">
                Edit Package — {editForm.title_id || editForm.title}
              </h3>
              <button
                type="button"
                onClick={cancelEdit}
                className="p-1 rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-gray-600 dark:text-gray-400 mb-1">
                Title
              </label>
              <input
                type="text"
                value={editForm.title_id}
                onChange={(e) => setEditForm({ ...editForm, title_id: e.target.value, title: "" })}
                className="w-full px-3 py-2 rounded-xl text-xs bg-gray-50 dark:bg-[#13222E] border border-gray-200 dark:border-white/10 text-gray-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-gray-600 dark:text-gray-400 mb-1">
                Secondary Title (optional)
              </label>
              <input
                type="text"
                value={editForm.titleSecondary_id || ""}
                onChange={(e) =>
                  setEditForm({ ...editForm, titleSecondary_id: e.target.value, titleSecondary: "" })
                }
                className="w-full px-3 py-2 rounded-xl text-xs bg-gray-50 dark:bg-[#13222E] border border-gray-200 dark:border-white/10 text-gray-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-gray-600 dark:text-gray-400 mb-1">
                Quote
              </label>
              <textarea
                rows={2}
                value={editForm.quote_id}
                onChange={(e) => setEditForm({ ...editForm, quote_id: e.target.value, quote: "" })}
                className="w-full px-3 py-2 rounded-xl text-xs bg-gray-50 dark:bg-[#13222E] border border-gray-200 dark:border-white/10 text-gray-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-gray-600 dark:text-gray-400 mb-1">
                Description
              </label>
              <textarea
                rows={3}
                value={editForm.description_id}
                onChange={(e) =>
                  setEditForm({ ...editForm, description_id: e.target.value, description: "" })
                }
                className="w-full px-3 py-2 rounded-xl text-xs bg-gray-50 dark:bg-[#13222E] border border-gray-200 dark:border-white/10 text-gray-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-gray-600 dark:text-gray-400 mb-1">
                Price Display
              </label>
              <input
                type="text"
                value={editForm.price_id}
                onChange={(e) => setEditForm({ ...editForm, price_id: e.target.value, price: "" })}
                className="w-full px-3 py-2 rounded-xl text-xs bg-gray-50 dark:bg-[#13222E] border border-gray-200 dark:border-white/10 text-gray-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-gray-600 dark:text-gray-400 mb-1">
                WhatsApp Message
              </label>
              <textarea
                rows={2}
                value={editForm.whatsappMessage}
                onChange={(e) =>
                  setEditForm({ ...editForm, whatsappMessage: e.target.value, whatsappMessage_en: "" })
                }
                className="w-full px-3 py-2 rounded-xl text-xs bg-gray-50 dark:bg-[#13222E] border border-gray-200 dark:border-white/10 text-gray-900 dark:text-white"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-gray-100 dark:border-white/[0.08]">
              <button
                type="button"
                onClick={cancelEdit}
                className="h-10 px-4 rounded-xl text-xs font-semibold text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-white/[0.08] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={saveCurrentEdit}
                className="h-10 px-5 rounded-xl text-xs font-bold text-gray-950 bg-[#00C4D4] hover:bg-[#00B4C3] transition-colors cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
