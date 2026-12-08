import { Icon, type IconName } from "./icon";
import { Keycap, type KeycapProps } from "./keycap";

export type IconKeyProps = Omit<KeycapProps, "children"> & {
  icon: IconName;
  /** Side of the square key, in points. Never below the touch target. */
  size?: number;
};

/** A square key with one icon: menu, back, close, settings, more. */
export function IconKey({ icon, size = 50, style, ...rest }: IconKeyProps) {
  return (
    <Keycap {...rest} style={[{ width: size, height: size }, style]}>
      <Icon name={icon} size={24} />
    </Keycap>
  );
}
