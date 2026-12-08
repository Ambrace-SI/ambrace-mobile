import { Mark } from "@/components/brand/mark";
import { Surface } from "@/components/ui/surface";

/** The dial at its full size, and how its rings and mark scale from it. */
export const DIAL_MAX = 232;
export const DIAL_MIN = 120;
const RING = 16 / DIAL_MAX;
const MARK = 88 / DIAL_MAX;

/**
 * The centre of Home: a raised ring, a sunken well, a raised cap, and the
 * mark. The mark is grey until a chapter is chosen, then wakes up. It is a
 * picture, not a control: nothing happens when it is touched.
 */
export function Dial({
  awake,
  size = DIAL_MAX,
}: {
  awake: boolean;
  size?: number;
}) {
  const ring = Math.round(size * RING);
  return (
    <Surface
      look="raised"
      radius="pill"
      style={{ width: size, height: size, padding: ring }}
    >
      <Surface look="sunken" radius="pill" style={{ flex: 1, padding: ring }}>
        <Surface
          look="raisedCap"
          radius="pill"
          style={{ flex: 1, alignItems: "center", justifyContent: "center" }}
        >
          <Mark size={Math.round(size * MARK)} awake={awake} />
        </Surface>
      </Surface>
    </Surface>
  );
}
