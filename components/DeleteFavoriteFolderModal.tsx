import { Trash2 } from "lucide-react";
import { FavoriteFolder } from "../utils/types";
import { ConfirmDialog, ConfirmWarningIcon } from "./ConfirmDialog";

interface DeleteFavoriteFolderModalProps {
  folder: FavoriteFolder | null;
  isDeleting: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}

export const DeleteFavoriteFolderModal = ({
  folder,
  isDeleting,
  onClose,
  onConfirm,
}: DeleteFavoriteFolderModalProps) => {
  return (
    <ConfirmDialog
      open={folder !== null}
      onClose={onClose}
      onConfirm={() => void onConfirm()}
      title="确认删除本地收藏夹？"
      description={
        <>
          将永久删除插件本地保存的收藏夹「{folder?.title}」及其中的全部收藏记录。 此操作不会删除 B
          站线上收藏夹，下次刷新或同步时该收藏夹可能重新出现。
        </>
      }
      icon={<ConfirmWarningIcon />}
      confirmLabel="确认删除"
      pendingLabel="正在删除..."
      isPending={isDeleting}
      confirmIcon={<Trash2 className="h-4 w-4" aria-hidden="true" />}
      labelledBy="delete-favorite-folder-title"
      describedBy="delete-favorite-folder-description"
    />
  );
};
