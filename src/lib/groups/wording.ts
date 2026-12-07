/** "Teacher · Ms Rao · Class 9": who runs a group a student is in. */
export function describeGroup(group: {
  owner_name: string;
  class_level: number | null;
}): string {
  return [
    "Teacher",
    group.owner_name,
    group.class_level === null ? null : `Class ${group.class_level}`,
  ]
    .filter(Boolean)
    .join(" · ");
}
