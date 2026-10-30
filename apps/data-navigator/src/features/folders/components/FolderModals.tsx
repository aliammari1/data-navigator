"use client";

import { FolderPlus, Pencil, Trash2 } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { FSNode } from "../types";

function FolderDialog({
  open,
  onClose,
  title,
  description,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description: ReactNode;
  children: ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={(nextOpen) => !nextOpen && onClose()}>
      <DialogContent
        className="w-80 gap-4 rounded-2xl border border-border bg-card p-6 shadow-2xl"
        showCloseButton={false}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg font-bold">{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}

function Actions({
  onClose,
  onAction,
  label,
  disabled,
  destructive = false,
}: {
  onClose: () => void;
  onAction: () => void;
  label: string;
  disabled?: boolean;
  destructive?: boolean;
}) {
  return (
    <DialogFooter className="flex-row gap-2">
      <Button type="button" variant="secondary" onClick={onClose} className="flex-1">
        Annuler
      </Button>
      <Button
        type="button"
        variant={destructive ? "destructive" : "default"}
        onClick={onAction}
        disabled={disabled}
        className="flex-1"
      >
        {label}
      </Button>
    </DialogFooter>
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
    <FolderDialog
      open={open}
      onClose={onClose}
      title={
        <>
          <Pencil className="h-5 w-5 text-amber-500" /> Renommer
        </>
      }
      description="Saisissez le nouveau nom du dossier."
    >
      <input
        type="text"
        aria-label="Nouveau nom du dossier"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && value.trim()) onCommit();
        }}
        className="w-full rounded-lg border border-border bg-muted px-3 py-2 placeholder-muted-foreground focus:border-primary focus:outline-none"
      />
      <Actions onClose={onClose} onAction={onCommit} label="Renommer" disabled={!value.trim()} />
    </FolderDialog>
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
    <FolderDialog
      open={open}
      onClose={onClose}
      title={
        <>
          <FolderPlus className="h-5 w-5 text-primary" /> Nouveau dossier
        </>
      }
      description={
        <>
          Dans : <span className="text-foreground">{parentName}</span>
        </>
      }
    >
      <input
        type="text"
        aria-label="Nom du nouveau dossier"
        placeholder="Nom du dossier…"
        value={folderName}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && folderName.trim()) onCreate();
        }}
        className="w-full rounded-lg border border-border bg-muted px-3 py-2 placeholder-muted-foreground focus:border-primary focus:outline-none"
      />
      <Actions onClose={onClose} onAction={onCreate} label="Créer" disabled={!folderName.trim()} />
    </FolderDialog>
  );
}

export interface DeleteConfirmModalProps {
  node: FSNode | null;
  onConfirm: (node: FSNode) => void;
  onClose: () => void;
}

export function DeleteConfirmModal({ node, onConfirm, onClose }: DeleteConfirmModalProps) {
  const isFolder = node?.type === "folder";
  const isDocument = Boolean(node?.localPath);
  return (
    <FolderDialog
      open={Boolean(node)}
      onClose={onClose}
      title={
        <>
          <Trash2 className="h-5 w-5 text-destructive" />
          {isFolder
            ? "Supprimer le dossier"
            : isDocument
              ? "Supprimer le document"
              : "Retirer du catalogue"}
        </>
      }
      description={
        node ? (
          isFolder ? (
            <>
              Supprimer « <span className="text-foreground">{node.name}</span> » ? Les jeux de
              données qu’il contient seront déplacés vers la racine.
            </>
          ) : isDocument ? (
            <>
              Supprimer « <span className="text-foreground">{node.name}</span> » ? Le fichier local
              et sa source modifiable associée, si elle existe, seront supprimés de cet appareil.
              Cette action est irréversible.
            </>
          ) : (
            <>
              Retirer « <span className="text-foreground">{node.name}</span> » du catalogue ? Le
              fichier d’origine sur cet appareil ne sera pas supprimé.
            </>
          )
        ) : (
          ""
        )
      }
    >
      <Actions
        onClose={onClose}
        onAction={() => {
          if (node) onConfirm(node);
          onClose();
        }}
        label={isFolder || isDocument ? "Supprimer" : "Retirer"}
        destructive
      />
    </FolderDialog>
  );
}

export function BulkRemoveConfirmModal({
  datasetCount,
  documentCount,
  onConfirm,
  onClose,
}: {
  datasetCount: number;
  documentCount: number;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <FolderDialog
      open={datasetCount + documentCount > 0}
      onClose={onClose}
      title={
        <>
          <Trash2 className="h-5 w-5 text-destructive" /> Confirmer la suppression
        </>
      }
      description={
        <>
          {documentCount > 0 && (
            <>
              {documentCount} document{documentCount > 1 ? "s" : ""} local
              {documentCount > 1 ? "aux" : ""} et leurs sources modifiables associées, si elles
              existent, seront supprimés de cet appareil.{" "}
            </>
          )}
          {datasetCount > 0 && (
            <>
              {datasetCount} jeu{datasetCount > 1 ? "x" : ""} de données seront retirés du catalogue
              ; leurs fichiers d’origine ne seront pas supprimés.{" "}
            </>
          )}
          {documentCount > 0 && "La suppression des documents est irréversible."}
        </>
      }
    >
      <Actions
        onClose={onClose}
        onAction={onConfirm}
        label={documentCount > 0 ? "Supprimer et retirer" : "Retirer"}
        destructive
      />
    </FolderDialog>
  );
}
