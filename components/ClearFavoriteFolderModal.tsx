import { Trash2 } from "lucide-react";
import { FavoriteFolder } from "../utils/types";
import { ConfirmDialog, ConfirmWarningIcon } from "./ConfirmDialog";

interface ClearFavoriteFolderModalProps {
  folder: FavoriteFolder | null;
  localResourceCount: number;
  isClearing: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}

export const ClearFavoriteFolderModal = ({
  folder,
  localResourceCount,
  isClearing,
  onClose,
  onConfirm,
}: ClearFavoriteFolderModalProps) => {
  return (
    <ConfirmDialog
      open={folder !== null}
      onClose={onClose}
      onConfirm={() => void onConfirm()}
      title="确认清空本地收藏？"
      description={
        <>
          将永久删除插件本地保存的「{folder?.title}」中 {localResourceCount}
          条收藏记录。此操作不会取消 B 站线上收藏，下次同步时可能重新下载。
        </>
      }
      icon={<ConfirmWarningIcon />}
      confirmLabel="确认清空"
      pendingLabel="正在清空..."
      isPending={isClearing}
      confirmIcon={<Trash2 className="h-4 w-4" aria-hidden="true" />}
      labelledBy="clear-favorite-folder-title"
      describedBy="clear-favorite-folder-description"
    />
  );
};
