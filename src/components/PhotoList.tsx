import React from "react";
import { PhotoCapture } from "../types";
import { Trash2, CheckCircle2, Clock, Image as ImageIcon } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

interface PhotoListProps {
  photos: PhotoCapture[];
  selectedPhotoId: string | null;
  onSelectPhoto: (id: string) => void;
  onDeletePhoto: (id: string) => void;
}

export default function PhotoList({ photos, selectedPhotoId, onSelectPhoto, onDeletePhoto }: PhotoListProps) {
  if (photos.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center p-8 bg-slate-55/50 border border-dashed border-slate-200 rounded text-center">
        <ImageIcon className="text-slate-400 mb-2 w-8 h-8" />
        <p className="text-xs text-slate-600 font-medium font-sans">Nenhuma foto capturada</p>
        <p className="text-[10px] text-slate-450 mt-1 max-w-[200px]">Utilize a câmera ou carregue um arquivo para começar</p>
      </div>
    );
  }

  return (
    <div id="photo-gallery-comp" className="space-y-3">
      <div className="flex items-center justify-between">
        <h4 className="text-[10px] font-bold uppercase text-slate-400 tracking-wider">Histórico de Capturas ({photos.length})</h4>
        <span className="text-[10px] text-slate-400 font-mono">Selecione para anexar</span>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
        <AnimatePresence mode="popLayout">
          {photos.map((photo) => {
            const isSelected = selectedPhotoId === photo.id;
            return (
              <motion.div
                key={photo.id}
                layout
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                whileHover={{ y: -2 }}
                onClick={() => onSelectPhoto(photo.id)}
                className={`relative aspect-square cursor-pointer rounded overflow-hidden border transition-all ${
                  isSelected
                    ? "border-indigo-600 ring-4 ring-indigo-50 bg-white shadow-sm"
                    : "border-slate-200 bg-slate-50 hover:border-slate-350"
                }`}
              >
                {/* Photo Image display tag */}
                <img
                  src={photo.base64Data}
                  alt={`Captura ${photo.id}`}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover transition-transform duration-300 hover:scale-105"
                />

                {/* Shading filter vignette */}
                <div className="absolute inset-0 bg-gradient-to-t from-slate-900/60 via-transparent to-transparent pointer-events-none" />

                {/* Header attachment indicators */}
                <div className="absolute top-2 left-2 z-10">
                  {isSelected && (
                    <span className="flex items-center gap-1.5 px-1.5 py-0.5 bg-indigo-600 text-white font-semibold rounded text-[9px] shadow-sm">
                      <CheckCircle2 size={10} />
                      Anexado
                    </span>
                  )}
                </div>

                {/* Clock indicator footer bar */}
                <div className="absolute bottom-2 inset-x-2 flex items-center justify-between z-10 text-[9px] text-white">
                  <span className="flex items-center gap-1 font-mono font-semibold">
                    <Clock size={10} className="text-slate-100" />
                    {photo.timestamp}
                  </span>
                  
                  <button
                    onClick={(e) => {
                      e.stopPropagation(); // Avoid selecting when clicking delete icon!
                      onDeletePhoto(photo.id);
                    }}
                    className="p-1 bg-white/90 hover:bg-red-50 text-slate-700 hover:text-red-600 border border-slate-200 rounded shadow-sm transition-all cursor-pointer"
                    title="Excluir foto"
                  >
                    <Trash2 size={11} />
                  </button>
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </div>
  );
}
