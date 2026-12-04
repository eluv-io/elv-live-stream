import {useDisclosure} from "@mantine/hooks";
import {notifications} from "@mantine/notifications";
import {IconCopy, IconLabel, IconPlayerPlay, IconPlayerStop, IconRefresh, IconTrash} from "@tabler/icons-react";
import DuplicateStreamModal from "@/pages/streams/modals/DuplicateStreamModal.jsx";
import EditTagsModal from "@/pages/streams/modals/EditTagsModal.jsx";
import {streamModalStore, streamStatusStore} from "@/stores/index.ts";
import {EndIcon} from "@/assets/icons/index.js";

/** Batch actions for the selected streams (shared by Streams and Monitor), plus the modals they open. */
const useStreamBatchActions = ({selectedRecords, setSelectedRecords}) => {
  const [showDuplicateModal, {open: openDuplicate, close: closeDuplicate}] = useDisclosure(false);
  const [showEditTagsModal, {open: openEditTags, close: closeEditTags}] = useDisclosure(false);

  const CurrentRecords = () => selectedRecords.map(r => streamStatusStore.streams[r.slug] ?? r);

  const RefreshSelectedStatus = () =>
    Promise.all(selectedRecords.map(r => streamStatusStore.CheckStatus({objectId: r.objectId, slug: r.slug, update: true})));

  const OpenBatchModal = (op) => {
    streamModalStore.SetBatchModal({
      op,
      records: CurrentRecords(),
      notifications,
      Callback: RefreshSelectedStatus
    });
  };

  const noneSelected = selectedRecords.length === 0;

  const actions = [
    {label: "Start", id: "start-batch-action", icon: IconPlayerPlay, onClick: () => OpenBatchModal("START"), disabled: noneSelected},
    {label: "Stop", id: "stop-batch-action", icon: IconPlayerStop, onClick: () => OpenBatchModal("STOP"), disabled: noneSelected},
    {label: "Restart", id: "restart-batch-action", icon: IconRefresh, onClick: () => OpenBatchModal("RESTART"), disabled: noneSelected},
    {label: "Deactivate", id: "deactivate-batch-action", icon: () => <EndIcon width={16} height={16} />, onClick: () => OpenBatchModal("DEACTIVATE"), disabled: noneSelected},
    {
      label: "Delete",
      id: "delete-batch-action",
      icon: IconTrash,
      onClick: () => streamModalStore.SetBatchModal({
        op: "DELETE",
        records: CurrentRecords(),
        notifications,
        Callback: () => setSelectedRecords([])
      }),
      disabled: noneSelected
    },
    {label: "Duplicate", id: "duplicate-batch-action", icon: IconCopy, onClick: openDuplicate, disabled: selectedRecords.length !== 1},
    {label: "Edit Tags", id: "edit-tags-batch-action", icon: IconLabel, onClick: openEditTags, disabled: noneSelected}
  ];

  const modals = (
    <>
      <DuplicateStreamModal
        opened={showDuplicateModal}
        onClose={closeDuplicate}
        records={selectedRecords}
      />
      <EditTagsModal
        opened={showEditTagsModal}
        onClose={closeEditTags}
        records={CurrentRecords()}
      />
    </>
  );

  return {actions, modals};
};

export default useStreamBatchActions;
