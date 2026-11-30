import {SimpleGrid, TextInput} from "@mantine/core";
import {DatePickerInput} from "@mantine/dates";

// Asset ID / Date / Title ID inputs for content-group streams (written as fabric query fields).
const StreamQueryFields = ({form, mb=18}) => {
  return (
    <SimpleGrid cols={3} spacing="xl" mb={mb}>
      <TextInput
        label="Asset ID"
        placeholder="Enter an asset ID"
        key={form.key("assetId")}
        {...form.getInputProps("assetId")}
      />
      <DatePickerInput
        label="Date"
        placeholder="Select a date"
        valueFormat="YYYY-MM-DD"
        clearable
        key={form.key("date")}
        {...form.getInputProps("date")}
      />
      <TextInput
        label="Title ID"
        placeholder="Enter a title ID"
        key={form.key("titleId")}
        {...form.getInputProps("titleId")}
      />
    </SimpleGrid>
  );
};

export default StreamQueryFields;
