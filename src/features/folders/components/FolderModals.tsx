"use client";

import { FolderPlus, Pencil, Trash2 } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import type { ReactNode } from "react";
import type { FSNode } from "../types";

export function Overlay({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[110] flex items-center justify-center bg-black/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.94, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.94, opacity: 0 }}
        className="w-80 rounded-2xl border border-border bg-card p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </motion.div>
    </motion.div>
  );
}

export interface RenameModalProps {
  open: boolean;
  value: string;
  onChange: (value: string) => void;
  onCommit: () => void;
  onClose: () => void;
}

export function RenameModal({ open, value, onChange, onCommit, onClose }: RenameModalProps) {
  return (
    <AnimatePresence>
      {open && (
        <Overlay onClose={onClose}>
          <h3 className="mb-3 flex items-center gap-2 text-lg font-bold">
            <Pencil className="h-5 w-5 text-amber-500" /> Renommer
          </h3>
          <input
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") onCommit();
              if (e.key === "Escape") onClose();
            }}
            autoFocus
            className="mb-4 w-full rounded-lg border border-border bg-muted px-3 py-2 placeholder-muted-foreground focus:border-primary focus:outline-none"
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-lg bg-accent py-2 text-sm transition-colors hover:bg-accent/80"
            >
              Annuler
            </button>
            <button
              type="button"
              onClick={onCommit}
              disabled={!value.trim()}
              className="flex-1 rounded-lg bg-primary py-2 text-sm text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
            >
              Renommer
            </button>
          </div>
        </Overlay>
      )}
    </AnimatePresence>
  );
}

export interface NewFolderModalProps {
  open: boolean;
  folderName: string;
  parentName: string;
  onChange: (value: string) => void;
  onCreate: () => void;
  onClose: () => void;
}

export function NewFolderModal({
  open,
  folderName,
  parentName,
  onChange,
  onCreate,
  onClose,
}: NewFolderModalProps) {
  return (
    <AnimatePresence>
      {open && (
        <Overlay onClose={onClose}>
          <h3 className="mb-3 flex items-center gap-2 text-lg font-bold">
            <FolderPlus className="h-5 w-5 text-primary" /> Nouveau dossier
          </h3>
          <input
            type="text"
            placeholder="Nom du dossier…"
            value={folderName}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") onCreate();
              if (e.key === "Escape") onClose();
            }}
            autoFocus
            className="mb-2 w-full rounded-lg border border-border bg-muted px-3 py-2 placeholder-muted-foreground focus:border-primary focus:outline-none"
          />
          <p className="mb-4 text-xs text-muted-foreground">
            Dans : <span className="text-foreground">{parentName}</span>
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-lg bg-accent py-2 text-sm transition-colors hover:bg-accent/80"
            >
              Annuler
            </button>
            <button
              type="button"
              onClick={onCreate}
              disabled={!folderName.trim()}
              className="flex-1 rounded-lg bg-primary py-2 text-sm text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
            >
              Créer
            </button>
          </div>
        </Overlay>
      )}
    </AnimatePresence>
  );
}

export interface DeleteConfirmModalProps {
  node: FSNode | null;
  onConfirm: (node: FSNode) => void;
  onClose: () => void;
}

export function DeleteConfirmModal({ node, onConfirm, onClose }: DeleteConfirmModalProps) {
  return (
    <AnimatePresence>
      {node && (
        <Overlay onClose={onClose}>
          <h3 className="mb-2 flex items-center gap-2 text-lg font-bold">
            <Trash2 className="h-5 w-5 text-red-500" />
            {node.type === "folder" ? "Supprimer le dossier" : "Retirer du catalogue"}
          </h3>
          <p className="mb-4 text-sm text-muted-foreground">
            {node.type === "folder" ? (
              <>
                Supprimer « <span className="text-foreground">{node.name}</span> » ? Les jeux de
                données qu'il contient seront déplacés vers la racine (ils ne sont pas supprimés).
              </>
            ) : (
              <>
                Retirer « <span className="text-foreground">{node.name}</span> » du catalogue ?
              </>
            )}
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-lg bg-accent py-2 text-sm transition-colors hover:bg-accent/80"
            >
              Annuler
            </button>
            <button
              type="button"
              onClick={() => {
                onConfirm(node);
                onClose();
              }}
              className="flex-1 rounded-lg bg-red-500 py-2 text-sm text-white transition-colors hover:bg-red-500/90"
            >
              {node.type === "folder" ? "Supprimer" : "Retirer"}
            </button>
          </div>
        </Overlay>
      )}
    </AnimatePresence>
  );
}
