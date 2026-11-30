"use client";

import React, { useState, useEffect } from "react";
import { EventTemplate } from "@/types/events";
import { eventsApi } from "@/lib/events-api";
import { BookOpen, Eye, FileText, Layers, Sparkles, Star, Trash2, X } from "lucide-react";

interface EventTemplatesLibraryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectTemplate: (template: EventTemplate) => void;
}

export const EventTemplatesLibraryModal: React.FC<EventTemplatesLibraryModalProps> = ({
  isOpen,
  onClose,
  onSelectTemplate,
}) => {
  const [templates, setTemplates] = useState<EventTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [previewTemplate, setPreviewTemplate] = useState<EventTemplate | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    loadTemplates();
  }, [isOpen]);

  const loadTemplates = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await eventsApi.listTemplates();
      setTemplates(res.templates || []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load event templates.");
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteCustomTemplate = async (tpl: EventTemplate) => {
    if (tpl.is_starter) return;
    if (confirmDeleteId !== tpl.id) {
      setConfirmDeleteId(tpl.id);
      return;
    }
    setConfirmDeleteId(null);
    setDeletingId(tpl.id);
    setError(null);
    try {
      await eventsApi.deleteCustomTemplate(tpl.id);
      setTemplates((prev) => prev.filter((t) => t.id !== tpl.id));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to delete custom template.");
    } finally {
      setDeletingId(null);
    }
  };

  if (!isOpen) return null;

  const categories = ["all", "Workshop", "Competition", "Exam", "Internship", "Feedback"];

  const filteredTemplates = templates.filter((t) => {
    const matchCat =
      selectedCategory === "all" || t.category.toLowerCase() === selectedCategory.toLowerCase();
    const matchQuery =
      !searchQuery ||
      t.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.purpose.toLowerCase().includes(searchQuery.toLowerCase());
    return matchCat && matchQuery;
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/60 dark:bg-black/75 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="relative w-full max-w-4xl max-h-[92vh] flex flex-col rounded-3xl border border-slate-200 dark:border-[#292929] bg-white dark:bg-[#181818] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 dark:border-[#262626] flex items-center justify-between">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-[#242424] flex items-center justify-center text-slate-700 dark:text-[#5DD62C] shrink-0 mt-0.5">
              <BookOpen className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-900 dark:text-[#F5F5F5]">
                  CCE Forms Templates Library
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-200">
                  5 Pro Starters
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-[#A3A3A3] mt-0.5">
                Choose a starter template to pre-populate sections, questions, and validation rules. Fully customizable before publishing.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close templates library"
            className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-[#252525] text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Filter bar */}
        <div className="px-6 py-3 border-b border-slate-100 dark:border-[#262626] bg-slate-50/50 dark:bg-[#1c1c1c] flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5 w-full sm:w-auto">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1 rounded-xl text-xs font-semibold capitalize cursor-pointer transition-all ${
                  selectedCategory === cat
                    ? "bg-blue-600 dark:bg-[#5DD62C] text-white dark:text-black shadow-2xs"
                    : "bg-white dark:bg-[#262626] text-slate-600 dark:text-slate-300 hover:text-slate-900"
                }`}
              >
                {cat === "all" ? "All Templates" : cat}
              </button>
            ))}
          </div>

          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search templates..."
            className="w-full sm:w-56 px-3 py-1.5 text-xs rounded-xl border border-slate-300 dark:border-[#333] bg-white dark:bg-[#222] text-slate-900 dark:text-[#F5F5F5]"
          />
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {loading ? (
            <div className="p-16 text-center text-xs text-slate-400 animate-pulse">
              Loading starter templates library...
            </div>
          ) : error ? (
            <div className="p-6 text-center space-y-2">
              <p className="text-xs text-rose-500 font-semibold">{error}</p>
              <button
                type="button"
                onClick={loadTemplates}
                className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-[#262626] text-xs font-semibold"
              >
                Retry
              </button>
            </div>
          ) : filteredTemplates.length === 0 ? (
            <div className="p-16 text-center text-xs text-slate-400">
              No templates match your search criteria.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredTemplates.map((tpl) => {
                const secCount = tpl.sections_config?.length || 0;
                const fieldCount = tpl.fields_config?.length || 0;
                const isStarter = Boolean(tpl.is_starter);

                return (
                  <div
                    key={tpl.id}
                    className="p-5 rounded-2xl border border-slate-200 dark:border-[#292929] bg-white dark:bg-[#202020] hover:border-blue-400 dark:hover:border-[#5DD62C] transition-all flex flex-col justify-between shadow-2xs space-y-3"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300">
                          {tpl.category}
                        </span>
                        {isStarter && (
                          <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400 inline-flex items-center gap-1">
                            <Star className="w-3 h-3 fill-current" />
                            <span>STARTER</span>
                          </span>
                        )}
                      </div>

                      <div>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-[#F5F5F5]">
                          {tpl.name}
                        </h3>
                        <p className="text-xs text-slate-600 dark:text-slate-300 font-medium mt-0.5 line-clamp-1">
                          {tpl.purpose}
                        </p>
                        <p className="text-[11px] text-slate-400 dark:text-[#888] mt-1 line-clamp-2 leading-relaxed">
                          {tpl.description}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-[#282828] font-medium">
                          <Layers className="w-3 h-3" />
                          <span>{secCount} Sections</span>
                        </span>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-[#282828] font-medium">
                          <FileText className="w-3 h-3" />
                          <span>{fieldCount} Fields</span>
                        </span>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-[#282828] font-medium">
                          <Sparkles className="w-3 h-3" />
                          <span>{tpl.form_layout_mode === "single_page" ? "Single Page" : "Multi-Step"}</span>
                        </span>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-100 dark:border-[#2b2b2b] flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPreviewTemplate(tpl)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-[#333] hover:bg-slate-100 dark:hover:bg-[#262626] text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Preview</span>
                        </button>
                        {!isStarter && (
                          confirmDeleteId === tpl.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleDeleteCustomTemplate(tpl)}
                                disabled={deletingId === tpl.id}
                                className="px-2.5 py-1.5 rounded-xl bg-rose-600 text-white text-[11px] font-semibold cursor-pointer"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1.5 rounded-xl border border-slate-200 dark:border-[#333] text-[11px] font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleDeleteCustomTemplate(tpl)}
                              disabled={deletingId === tpl.id}
                              aria-label="Delete custom template"
                              className="inline-flex items-center justify-center p-1.5 rounded-xl border border-rose-200 dark:border-rose-900/50 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer disabled:opacity-50"
                              title="Delete custom template"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          onSelectTemplate(tpl);
                          onClose();
                        }}
                        className="px-4 py-1.5 rounded-xl bg-blue-600 dark:bg-[#5DD62C] hover:bg-blue-700 dark:hover:bg-[#4cb824] text-white dark:text-black text-xs font-semibold cursor-pointer shadow-2xs active:scale-95 transition-all"
                      >
                        Use Template →
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Template Detail Preview Modal */}
      {previewTemplate && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs animate-in zoom-in-95 duration-100">
          <div className="relative w-full max-w-2xl max-h-[85vh] flex flex-col rounded-3xl border border-slate-200 dark:border-[#333] bg-white dark:bg-[#181818] shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-[#292929] flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-blue-600 dark:text-[#5DD62C]">
                  Template Blueprint Preview
                </span>
                <h3 className="text-base font-bold text-slate-900 dark:text-[#F5F5F5] mt-0.5">
                  {previewTemplate.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewTemplate(null)}
                aria-label="Close preview"
                className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-[#252525] text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#202020] text-xs space-y-1">
                <span className="font-bold text-slate-800 dark:text-slate-200">Recommended Usage:</span>
                <p className="text-slate-600 dark:text-slate-300">{previewTemplate.purpose}</p>
              </div>

              {/* Sections Breakdown */}
              <div className="space-y-3">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-[#888]">
                  Included Form Sections ({previewTemplate.sections_config?.length || 0})
                </span>
                <div className="space-y-2">
                  {previewTemplate.sections_config?.map((sec, idx) => (
                    <div
                      key={sec.id}
                      className="p-3 rounded-xl border border-slate-200 dark:border-[#282828] bg-white dark:bg-[#1f1f1f] space-y-1"
                    >
                      <div className="flex items-center gap-2">
                        <span className="h-5 w-5 rounded-full bg-blue-100 dark:bg-[#5DD62C]/20 text-blue-700 dark:text-[#5DD62C] font-mono text-[10px] font-bold flex items-center justify-center">
                          {idx + 1}
                        </span>
                        <h4 className="text-xs font-bold text-slate-900 dark:text-[#F5F5F5]">
                          {sec.title}
                        </h4>
                      </div>
                      {sec.description && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 pl-7">
                          {sec.description}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Sample Questions */}
              <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-[#282828]">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-[#888]">
                  Pre-configured Fields ({previewTemplate.fields_config?.length || 0})
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  {previewTemplate.fields_config?.map((f) => (
                    <div
                      key={f.field_key}
                      className="p-2.5 rounded-xl border border-slate-100 dark:border-[#262626] bg-slate-50/50 dark:bg-[#202020]/60 space-y-0.5"
                    >
                      <span className="text-[10px] font-mono text-blue-600 dark:text-[#5DD62C] uppercase font-bold">
                        {f.field_type} {f.required && "• Required"}
                      </span>
                      <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                        {f.label}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="px-6 py-3 border-t border-slate-100 dark:border-[#292929] flex items-center justify-between">
              <button
                type="button"
                onClick={() => setPreviewTemplate(null)}
                className="px-4 py-1.5 text-xs font-semibold rounded-xl bg-slate-100 dark:bg-[#222] text-slate-700 dark:text-slate-300"
              >
                Back to Templates
              </button>

              <button
                type="button"
                onClick={() => {
                  const t = previewTemplate;
                  setPreviewTemplate(null);
                  onSelectTemplate(t);
                  onClose();
                }}
                className="px-5 py-2 text-xs font-semibold rounded-xl bg-blue-600 dark:bg-[#5DD62C] text-white dark:text-black cursor-pointer shadow-2xs"
              >
                Apply this Template →
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
