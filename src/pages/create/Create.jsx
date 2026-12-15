import {useEffect, useState} from "react";
import {observer} from "mobx-react-lite";
import {tenantStore, settingsStore, rootStore, streamEditStore, profileStore} from "@/stores/index.ts";
import {useNavigate} from "react-router-dom";
import {
  Box,
  Button,
  Divider,
  Flex,
  Loader,
  Select,
  SimpleGrid,
  Text,
  TextInput,
  Tooltip
} from "@mantine/core";
import {notifications} from "@mantine/notifications";
import {isNotEmpty, useForm} from "@mantine/form";
import {IconInfoCircle} from "@tabler/icons-react";

import PageContainer from "@/components/page-container/PageContainer.jsx";
import styles from "./Create.module.css";
import {ValidateTextField} from "@/utils/validators.ts";
import SectionTitle from "@/components/section-title/SectionTitle.jsx";
import StreamUrlSelector from "@/pages/create/stream-url-selector/StreamUrlSelector.jsx";
import StreamQueryFields from "@/components/stream-query-fields/StreamQueryFields.jsx";
import {DEFAULT_PLAYOUT_FORMATS} from "@/utils/constants";

const PermissionSelector = observer(({form}) => {
  const permissionLevels = rootStore.client.permissionLevels;

  return (
    <Select
      label={
        <Flex align="center" gap={6}>
          Permission
          <Tooltip
            multiline
            w={460}
            label={
              Object.values(rootStore.client.permissionLevels).map(({short, description}) =>
                <Flex
                  key={`permission-info-${short}`}
                  gap="1rem"
                  lh={1.25}
                  pb={5}
                >
                  <Flex flex="0 0 25%">{ short }:</Flex>
                  <Text fz="sm">{ description }</Text>
                </Flex>
              )
            }
          >
            <Flex w={16}>
              <IconInfoCircle color="var(--mantine-color-elv-gray-8)" />
            </Flex>
          </Tooltip>
        </Flex>
      }
      description="Stream permission level."
      name="permission"
      placeholder="Select Permission"
      allowDeselect={false}
      data={
        Object.keys(permissionLevels || {}).map(permissionName => (
          {
            label: permissionLevels[permissionName].short,
            value: permissionName
          }
        ))
      }
      {...form.getInputProps("permission")}
    />
  );
});

const Create = observer(() => {
  const navigate = useNavigate();
  const [isCreating, setIsCreating] = useState(false);
  const [activeUrlTypeTab, setActiveUrlTypeTab] = useState("");
  const [loadedDedicatedNodes, setLoadedDedicatedNodes] = useState(false);

  useEffect(() => {
    const promises = [
      tenantStore.LoadAccessGroups(),
      tenantStore.LoadLibraries(),
      settingsStore.LoadStreamUrls()
    ];

    if(profileStore.state !== "loaded") {
      promises.push(profileStore.LoadProfiles());
    }

    if(!settingsStore.loadedDedicatedNodes) {
      promises.push(settingsStore.LoadDedicatedNodes());
    }

    Promise.all(promises)
      .then(() => {});
  }, []);

  const [profilesData, setProfilesData] = useState([]);

  const form = useForm({
    mode: "uncontrolled",
    initialValues: {
      accessGroup: "",
      assetId: "",
      customUrl: "", // Controlled by local state
      description: "",
      displayTitle: "",
      libraryId: "",
      name: "",
      permission: "editable",
      encryption: DEFAULT_PLAYOUT_FORMATS,
      configProfile: "",
      date: null,
      node: "",
      protocol: "mpegts", // Controlled by local state
      retention: "86400",
      titleId: "",
      url: "" // Controlled by local state
    },
    validate: {
      name: isNotEmpty("Name is required"),
      url: (value, values) => values.protocol === "custom" ? null : value ? null : "URL is required",
      customUrl: (value, values) => values.protocol === "custom" ? value ? null : "Custom URL is required" : null,
      libraryId: isNotEmpty("Library is required"),
      description: (value) => value ? ValidateTextField({value, key: "Description"}) : null,
      displayTitle: (value) => value ? ValidateTextField({value, key: "Display Title"}) : null
    }
  });

  useEffect(() => {
    if(profileStore.profiles) {
      const options = Object.keys(profileStore.sortedProfiles)
        .map(item => ({label: profileStore.profiles[item]?.name, value: item}));

      setProfilesData(options);
    }
  }, [profileStore.profiles]);

  useEffect(() => {
    if(settingsStore.loadedDedicatedNodes) {
      setActiveUrlTypeTab(settingsStore.dedicatedNodesList.length > 0 ? "dedicated" : "public");
      setLoadedDedicatedNodes(true);
    }
  }, [settingsStore.dedicatedNodes, settingsStore.loadedDedicatedNodes]);

  const HandleSubmit = async () => {
    setIsCreating(true);

    try {
      const {
        accessGroup,
        assetId,
        configProfile,
        date,
        titleId,
        customUrl,
        description,
        displayTitle,
        encryption,
        libraryId,
        name,
        node: nodeId,
        permission,
        protocol,
        retention,
        url: formUrl
      } = form.getValues();
      const url = protocol === "custom" ? customUrl : formUrl;

      let retentionData = null;
      let persistent = false;

      if(retention) {
        if(retention === "indefinite") {
          persistent = true;
        } else {
          retentionData = parseInt(retention);
        }
      }

      const {objectId: responseObjectId} = await streamEditStore.InitLiveStreamObject({
        accessGroup,
        description,
        displayTitle,
        encryption,
        libraryId,
        name,
        nodeId: activeUrlTypeTab === "dedicated" ? nodeId : undefined,
        permission,
        configProfile: configProfile ? profileStore.profiles[configProfile] : undefined,
        protocol,
        retention: retentionData,
        persistent,
        url,
        ...(settingsStore.useContentGroup ? {assetId: assetId.trim(), date: date || "", titleId: titleId.trim()} : {})
      });

      navigate(`/streams/${responseObjectId}`);
    } catch(error) {
      notifications.show({
        title: "Error",
        color: "red",
        message: "Unable to create live stream"
      });
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <PageContainer
      title="Create Live Stream"
    >
      <form onSubmit={form.onSubmit(HandleSubmit)} className={styles.form}>
        <SectionTitle mb={2}>Streaming Protocol</SectionTitle>
        <Text fz={12} c="elv-gray.6" mb={10}>Select a protocol to see available pre-allocated URLs.</Text>
        {
          loadedDedicatedNodes ?
          <StreamUrlSelector
            activeTab={activeUrlTypeTab}
            onActiveTabChange={setActiveUrlTypeTab}
            onProtocolChange={(value) => {
              form.setFieldValue("protocol", value);
              form.setFieldValue("url", "");
            }}
            onUrlChange={(value) => form.setFieldValue("url", value)}
            onCustomUrlChange={(value) => form.setFieldValue("customUrl", value)}
            onNodeChange={(value) => form.setFieldValue("node", value)}
            urlError={form.errors.url}
            customUrlError={form.errors.customUrl}
          /> : <Flex mb={25} mt={25}><Loader /></Flex>
        }

        <Divider mb={29} />
        <SectionTitle mb={10}>General</SectionTitle>

        <SimpleGrid cols={2} spacing={150} mb={18}>
          <TextInput
            label="Name"
            name="name"
            placeholder="Enter stream name"
            withAsterisk
            {...form.getInputProps("name")}
          />
          <TextInput
            label="Display Title"
            name="displayTitle"
            placeholder="Enter a title"
            {...form.getInputProps("displayTitle")}
          />
        </SimpleGrid>
        <TextInput
          label="Description"
          name="description"
          placeholder="Enter a description"
          description="Enter a description to provide more details and context."
          mb={29}
          {...form.getInputProps("description")}
        />
        {settingsStore.useContentGroup && <StreamQueryFields form={form} mb={29} />}
        <SimpleGrid cols={2} spacing={150} mb={29}>
          <Select
            key={profilesData}
            label="Config Profile"
            name="configProfile"
            data={[
              {label: "Built-in Configuration", value: ""},
              ...profilesData
            ]}
            placeholder={profileStore.state === "loaded" ? "Select Config Profile" : "Loading Profiles..."}
            description={
              profileStore.state !== "loaded" ? "Apply a predefined set of configuration settings to this stream." : (profilesData.length === 0) ? "No profiles are configured. Create a profile in Settings." : "Apply a predefined set of configuration settings to this stream. If no profile is selected, built-in settings will be applied."
            }
            allowDeselect={false}
            {...form.getInputProps("configProfile")}
          />
        </SimpleGrid>

        <Divider mb={29} />
        <SectionTitle mb={10}>Access</SectionTitle>

        <SimpleGrid cols={2} spacing={150} mb={12}>
          <Select
            label="Access Group"
            name="accessGroup"
            description="Access Group responsible for managing your live stream object."
            data={
              Object.keys(tenantStore.accessGroups || {}).map(accessGroupName => (
                {
                  label: accessGroupName,
                  value: accessGroupName
                }
              ))
            }
            placeholder="Select Access Group"
            {...form.getInputProps("accessGroup")}
          />

          <PermissionSelector form={form} />
        </SimpleGrid>

        <Select
          label="Library"
          name="libraryId"
          description="Select the library where your live stream object will be stored."
          required={true}
          data={
            Object.keys(tenantStore.libraries || {}).map(libraryId => (
              {
                label: tenantStore.libraries[libraryId].name || "",
                value: libraryId
              }
            ))
          }
          placeholder="Select Library"
          mb={29}
          {...form.getInputProps("libraryId")}
        />

        <Box mt={25} mb="2.5rem">
          <Button disabled={isCreating} type="submit" size="sm">
            { isCreating ? "Submitting..." : "Save" }
          </Button>
        </Box>
      </form>
    </PageContainer>
  );
});

export default Create;
