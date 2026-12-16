import {Suspense} from "react";
import {observer} from "mobx-react-lite";
import {Outlet} from "react-router-dom";
import {AppShell, Button, Flex, Loader} from "@mantine/core";
import {Notifications} from "@mantine/notifications";
import {rootStore} from "@/stores/index.ts";
import LeftNavigation from "@/components/left-navigation/LeftNavigation.jsx";
import DataWrapper from "@/components/data-wrapper/DataWrapper.jsx";
import ErrorBanner from "@/components/error/ErrorBanner";
import UpdateBanner from "@/components/version/UpdateBanner.jsx";
import ConfirmModal from "@/components/confirm-modal/ConfirmModal.jsx";
import OutputModals from "@/pages/outputs/OutputModals.jsx";

const PageLoader = () => (
  <Flex justify="center" align="center" h="100%" pt={48}>
    <Loader />
  </Flex>
);

// Required by useBlocker (StreamDetailsPage) for in-app nav guarding.
const AppLayout = observer(() => {
  return (
    <AppShell
      padding="0"
      navbar={{width: 70, breakpoint: "sm"}}
    >
      <LeftNavigation />
      <AppShell.Main>
        <UpdateBanner />
        <ErrorBanner />
        <Notifications zIndex={1000} position="top-right" autoClose={5000} />
        <DataWrapper>
          {
            rootStore.loaded ?
              <Suspense fallback={<PageLoader />}>
                <Outlet />
              </Suspense> :
              <PageLoader />
          }
          <ConfirmModal
            {...rootStore.streamModalStore.modalData}
            blockedMessage={
              rootStore.streamModalStore.staleStatusBlocked ?
                (rootStore.streamStatusStore.offline ?
                  "You're offline, so stream status can't be verified." :
                  "Stream status is out of date. Refresh status before continuing.") :
                undefined
            }
            blockedAction={
              <Button
                size="xs"
                variant="outline"
                color="orange"
                loading={rootStore.streamStatusStore.loadingStatus}
                disabled={rootStore.streamStatusStore.offline}
                onClick={() => rootStore.streamStatusStore.RefreshStatus()}
              >
                Refresh status
              </Button>
            }
          />
          <OutputModals />
        </DataWrapper>
      </AppShell.Main>
    </AppShell>
  );
});

export default AppLayout;
