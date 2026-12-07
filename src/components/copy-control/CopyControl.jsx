import {ActionIcon, CopyButton, Tooltip} from "@mantine/core";
import {IconCheck, IconCopy} from "@tabler/icons-react";

// stopPropagation keeps the click from triggering a clickable parent row
const CopyControl = ({value, size=20}) => (
  <CopyButton value={value} timeout={2000}>
    {({copied, copy}) => (
      <Tooltip label={copied ? "Copied" : "Copy"} position="bottom">
        <ActionIcon
          variant="transparent"
          c="elv-gray.6"
          size={size}
          aria-label="Copy"
          onClick={event => { event.stopPropagation(); copy(); }}
        >
          {copied ? <IconCheck size={size} /> : <IconCopy size={size} />}
        </ActionIcon>
      </Tooltip>
    )}
  </CopyButton>
);

export default CopyControl;
