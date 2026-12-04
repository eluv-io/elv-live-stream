import {Flex, SimpleGrid, Skeleton, Text, UnstyledButton} from "@mantine/core";
import styles from "./StatusSummaryBar.module.css";

const Tile = ({label, count, active, loading, onClick}) => (
  <UnstyledButton
    className={active ? `${styles.tile} ${styles.tileActive}` : styles.tile}
    onClick={onClick}
    aria-pressed={active}
  >
    <Flex justify="space-between" align="center" gap={8}>
      <Text fz="0.875rem" c="elv-gray.7" truncate>{label}</Text>
      {
        loading ?
          <Skeleton height={14} width={32} data-testid="tile-count-skeleton" /> :
          <Text fz="0.875rem" fw={600} c="elv-gray.9">{(count ?? 0).toLocaleString()}</Text>
      }
    </Flex>
  </UnstyledButton>
);

/**
 * Total tile plus one toggle tile per entry in `tiles`. Total is active when nothing is selected and clears the selection.
 * Total's count is always shown; the other counts show skeletons while `loading`.
 */
const StatusSummaryBar = ({
  tiles=[],
  counts={},
  selected=[],
  onChange,
  totalLabel="Total Streams",
  loading=false,
  mb=20
}) => {
  const Toggle = key => onChange(
    selected.includes(key) ? selected.filter(item => item !== key) : [...selected, key]
  );

  return (
    <SimpleGrid cols={{base: 3, lg: tiles.length + 1}} spacing={12} verticalSpacing={12} mb={mb}>
      <Tile
        label={totalLabel}
        count={counts.total}
        active={selected.length === 0}
        onClick={() => onChange([])}
      />
      {
        tiles.map(tile => (
          <Tile
            key={tile.key}
            label={tile.label}
            count={counts[tile.key]}
            active={selected.includes(tile.key)}
            loading={loading}
            onClick={() => Toggle(tile.key)}
          />
        ))
      }
    </SimpleGrid>
  );
};

export default StatusSummaryBar;
